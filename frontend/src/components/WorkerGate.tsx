import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import {
  createProfile,
  loadProfile,
  lockRemainingMs,
  PinLockedError,
  verifyPin,
  wipeLocalData,
  type WorkerProfile,
} from "../lib/profile";
import { wakeServer } from "../lib/wake";

type GateMode = "loading" | "setup" | "locked" | "open";

const HONEST_NOTE =
  "4-digit PIN sirf casual lock hai, strong security nahi. Prototype data is phone par encrypted nahi hai. PIN, hash ya salt kahin send ya log nahi hota.";

/** India only: 10 digits, first digit 6-9. The country code is fixed at +91. */
const INDIAN_MOBILE = /^[6-9]\d{9}$/;

/** Trim a pasted "+91 98765 43210" or "098765 43210" down to its 10 digits. */
export function normaliseMobile(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 10);
}

function mobileProblem(value: string): string | null {
  if (value.length !== 10) {
    return "Mobile number 10 ank ka hona chahiye. +91 ke baad sirf 10 ank likhein.";
  }
  if (!INDIAN_MOBILE.test(value)) {
    return "Indian mobile 6, 7, 8 ya 9 se shuru hota hai. Shuru ka 0 ya +91 hatayein.";
  }
  return null;
}

function Setup({ onDone }: { onDone: (profile: WorkerProfile) => void }) {
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [village, setVillage] = useState("");
  const [subcentre, setSubcentre] = useState("");
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !village.trim() || !subcentre.trim()) {
      setError("Naam, gaon aur sub-centre bharna zaroori hai.");
      return;
    }
    const mobileIssue = mobileProblem(mobile);
    if (mobileIssue) {
      setError(mobileIssue);
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError("PIN exactly 4 ank ka rakhein.");
      return;
    }
    if (pin !== confirm) {
      setError("Dono PIN ek jaise nahi hain.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const profile = await createProfile(
        {
          name: name.trim(),
          mobile,
          village: village.trim(),
          subcentre: subcentre.trim(),
        },
        pin,
      );
      onDone(profile);
    } catch {
      setError("Profile save nahi hui. Browser storage ki jagah check karein.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gate">
      <form className="gate__card" onSubmit={submit}>
        <p className="gate__eyebrow">ASHA-Voice · pehli baar</p>
        <h1 className="gate__title">Is phone ka worker profile</h1>
        <p className="gate__hint">
          Ye profile sirf is phone par rahega. Server par account nahi banta.
        </p>

        <label className="gate__field">
          <span>Naam</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            required
          />
        </label>
        <label className="gate__field">
          <span>Mobile (India, 10 ank)</span>
          <div className="gate__phone">
            <span className="gate__cc" aria-hidden="true">
              +91
            </span>
            <input
              value={mobile}
              onChange={(event) => setMobile(normaliseMobile(event.target.value))}
              aria-label="Mobile (10 ank)"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="98765 43210"
              maxLength={10}
              required
            />
          </div>
        </label>
        <label className="gate__field">
          <span>Gaon</span>
          <input
            value={village}
            onChange={(event) => setVillage(event.target.value)}
            autoComplete="address-level3"
            required
          />
        </label>
        <label className="gate__field">
          <span>Sub-centre</span>
          <input
            value={subcentre}
            onChange={(event) => setSubcentre(event.target.value)}
            required
          />
        </label>

        <div className="gate__pinrow">
          <label className="gate__field">
            <span>4-digit PIN</span>
            <input
              type="password"
              value={pin}
              onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={4}
              required
            />
          </label>
          <label className="gate__field">
            <span>PIN dobara</span>
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={4}
              required
            />
          </label>
        </div>

        <p className="gate__note">{HONEST_NOTE}</p>
        {error ? (
          <p className="alert alert--quiet" role="alert">
            {error}
          </p>
        ) : null}

        <button type="submit" className="pill pill--solid gate__submit" disabled={busy}>
          {busy ? "Save ho raha hai…" : "Profile bana kar shuru karein"}
        </button>
      </form>
    </div>
  );
}

function Lock({
  profile,
  onDone,
  onWipe,
}: {
  profile: WorkerProfile;
  onDone: () => void;
  onWipe: () => void;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(() => lockRemainingMs());
  const [forgot, setForgot] = useState(false);
  const [wipeWord, setWipeWord] = useState("");
  const [wiping, setWiping] = useState(false);
  const woke = useRef(false);

  // After the lock screen is interactive, nudge a sleeping Space. The timer is
  // cleared on unmount and never blocks PIN entry or lockout.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (woke.current) return;
      woke.current = true;
      void wakeServer();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setInterval(() => setRemaining(lockRemainingMs()), 1000);
    return () => window.clearInterval(timer);
  }, [remaining]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (remaining > 0) return;
    setBusy(true);
    setError(null);
    try {
      const ok = await verifyPin(pin);
      if (ok) {
        onDone();
        return;
      }
      setPin("");
      setError("Galat PIN. Thodi der baad dobara koshish karein.");
      setRemaining(lockRemainingMs());
    } catch (failure) {
      if (failure instanceof PinLockedError) {
        setRemaining(failure.remainingMs);
        setPin("");
        setError("Bahut baar galat PIN. Lock khatam hone ka intezaar karein.");
      } else {
        setError("PIN check nahi ho paya. Dobara koshish karein.");
      }
    } finally {
      setBusy(false);
    }
  };

  const wipe = async () => {
    if (wipeWord.trim().toUpperCase() !== "MITAO") return;
    setWiping(true);
    try {
      await wipeLocalData();
      onWipe();
    } catch {
      setError("Data wipe nahi ho paya. Browser storage check karein.");
    } finally {
      setWiping(false);
    }
  };

  return (
    <div className="gate">
      <form className="gate__card" onSubmit={submit}>
        <p className="gate__eyebrow">ASHA-Voice · locked</p>
        <h1 className="gate__title">Namaste, {profile.name}</h1>
        <p className="gate__hint">
          {profile.subcentre} · {profile.village}
        </p>

        <label className="gate__field">
          <span>4-digit PIN</span>
          <input
            type="password"
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            autoComplete="current-password"
            maxLength={4}
            autoFocus
            disabled={remaining > 0}
            required
          />
        </label>

        {remaining > 0 ? (
          <p className="gate__wait" role="status">
            Lock: {Math.ceil(remaining / 1000)}s baaki
          </p>
        ) : null}
        {error ? (
          <p className="alert alert--quiet" role="alert">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          className="pill pill--solid gate__submit"
          disabled={busy || remaining > 0}
        >
          {busy ? "Check ho raha hai…" : "Khulein"}
        </button>

        <p className="gate__note">{HONEST_NOTE}</p>

        {!forgot ? (
          <button type="button" className="linkbtn gate__forgot" onClick={() => setForgot(true)}>
            PIN bhool gaye?
          </button>
        ) : (
          <div className="gate__wipe">
            <p>
              PIN reset nahi hota. Aage badhne par <strong>is phone ke saare local records,
              patients, profile aur PIN</strong> mit jayenge. Server par kuch nahi jata, aur ye
              wapas nahi aayega.
            </p>
            <label className="gate__field">
              <span>Confirm karne ke liye MITAO likhein</span>
              <input
                value={wipeWord}
                onChange={(event) => setWipeWord(event.target.value)}
                autoComplete="off"
              />
            </label>
            <button
              type="button"
              className="pill pill--outline gate__submit"
              disabled={wiping || wipeWord.trim().toUpperCase() !== "MITAO"}
              onClick={wipe}
            >
              {wiping ? "Mita raha hai…" : "Sab local data mitao"}
            </button>
            <button type="button" className="linkbtn" onClick={() => setForgot(false)}>
              Cancel
            </button>
          </div>
        )}
      </form>
    </div>
  );
}

/** Local-only gate. Production mounts it around the app; tests can mount App directly. */
export default function WorkerGate({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<GateMode>("loading");
  const [profile, setProfile] = useState<WorkerProfile | null>(null);

  useEffect(() => {
    const saved = loadProfile();
    setProfile(saved);
    setMode(saved ? "locked" : "setup");
  }, []);

  if (mode === "loading") {
    return (
      <div className="gate">
        <p className="gate__hint" role="status">
          …
        </p>
      </div>
    );
  }

  if (mode === "setup") {
    return (
      <Setup
        onDone={(created) => {
          setProfile(created);
          setMode("open");
        }}
      />
    );
  }

  if (mode === "locked" && profile) {
    return (
      <Lock
        profile={profile}
        onDone={() => setMode("open")}
        onWipe={() => {
          setProfile(null);
          setMode("setup");
        }}
      />
    );
  }

  return <>{children}</>;
}
