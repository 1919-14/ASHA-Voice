import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import {
  ApiError,
  fetchMe,
  loginAccount,
  logoutAccount,
  registerAccount,
} from "../api/client";
import InstallApp from "./InstallApp";
import {
  clearSession,
  getAccount,
  getToken,
  saveSession,
  type Account,
} from "../lib/auth";

type Mode = "login" | "register";

export default function AuthGate({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getToken());
  const [account, setAccount] = useState<Account | null>(() => getAccount());
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || typeof navigator === "undefined" || !navigator.onLine) return;
    let cancelled = false;
    fetchMe()
      .then((user) => {
        if (!cancelled) setAccount(user);
      })
      .catch((failure: unknown) => {
        if (cancelled) return;
        if (failure instanceof ApiError && failure.status === 401) {
          clearSession();
          setToken(null);
          setAccount(null);
        }
        // A network failure keeps the cached session usable offline.
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) {
      setError("Email aur password bharein.");
      return;
    }
    if (mode === "register" && password.length < 8) {
      setError("Password kam se kam 8 characters ka rakhein.");
      return;
    }
    if (mode === "register" && password !== confirm) {
      setError("Dono password ek jaise nahi hain.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const session =
        mode === "register"
          ? await registerAccount(email, password)
          : await loginAccount(email, password);
      saveSession(session);
      setToken(session.token);
      setAccount(session.user);
      setPassword("");
      setConfirm("");
    } catch (failure) {
      if (failure instanceof ApiError) {
        if (failure.status === 409) setError("Is email se account pehle se hai. Sign in karein.");
        else if (failure.status === 401) setError("Email ya password galat hai.");
        else if (failure.status === 422) setError("Email sahi format mein likhein.");
        else setError("Server se baat nahi ho payi. Internet check karein.");
      } else {
        setError("Server se baat nahi ho payi. Internet check karein.");
      }
    } finally {
      setBusy(false);
    }
  };

  if (token) {
    return (
      <>
        {account ? (
          <div className="accountbar">
            <span>{account.email}</span>
            <button
              type="button"
              className="linkbtn"
              onClick={() => {
                void (async () => {
                  try {
                    await logoutAccount();
                  } catch {
                    // Offline sign-out only needs to clear this device.
                  }
                  clearSession();
                  setToken(null);
                  setAccount(null);
                })();
              }}
            >
              Sign out
            </button>
          </div>
        ) : null}
        {children}
      </>
    );
  }

  return (
    <div className="gate">
      <form className="gate__card" onSubmit={submit}>
        <p className="gate__eyebrow">ASHA-Voice · account</p>
        <div className="authmodes" role="tablist" aria-label="Account option">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={`authmodes__tab${mode === "login" ? " authmodes__tab--on" : ""}`}
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={`authmodes__tab${mode === "register" ? " authmodes__tab--on" : ""}`}
            onClick={() => {
              setMode("register");
              setError(null);
            }}
          >
            New account
          </button>
        </div>
        <h1 className="gate__title">
          {mode === "login" ? "Email se log in" : "Naya account banayein"}
        </h1>
        <p className="gate__hint">
          Account se records HF server par scoped rehte hain. Isi account se kisi bhi
          phone par wahi records milenge. 4-digit PIN sirf is phone ka lock hai.
        </p>

        <label className="gate__field">
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            inputMode="email"
            required
          />
        </label>
        <label className="gate__field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={mode === "register" ? 8 : 1}
            required
          />
        </label>
        {mode === "register" ? (
          <label className="gate__field">
            <span>Password dobara</span>
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
        ) : null}

        <p className="gate__note">
          Internet pehli sign-in aur sync ke liye chahiye. Signed-in hone par offline
          cached records khulte hain; naye records online hone par sync hote hain.
        </p>
        {error ? (
          <p className="alert alert--quiet" role="alert">
            {error}
          </p>
        ) : null}

        <button type="submit" className="pill pill--solid gate__submit" disabled={busy}>
          {busy ? "Wait…" : mode === "login" ? "Sign in" : "Account banayein"}
        </button>
        <button
          type="button"
          className="linkbtn gate__forgot"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError(null);
          }}
        >
          {mode === "login" ? "Naya account banayein" : "Pehle se account hai? Sign in"}
        </button>
        <div className="gate__install">
          <InstallApp lang="hinglish" />
        </div>
      </form>
    </div>
  );
}
