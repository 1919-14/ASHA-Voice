import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import {
  ApiError,
  fetchMe,
  loginAccount,
  logoutAccount,
  registerAccount,
  resetAccountPassword,
} from "../api/client";
import type { Lang } from "../api/types";
import InstallApp from "./InstallApp";
import LanguageSwitch from "./LanguageSwitch";
import {
  clearSession,
  getAccount,
  getToken,
  saveSession,
  type Account,
} from "../lib/auth";
import { loadLanguage, saveLanguage } from "../lib/language";

type Mode = "login" | "register" | "reset";

interface AuthWords {
  eyebrow: string;
  accountOption: string;
  login: string;
  register: string;
  titleLogin: string;
  titleRegister: string;
  titleReset: string;
  hint: string;
  hintReset: string;
  email: string;
  password: string;
  confirm: string;
  recovery: string;
  newPassword: string;
  confirmNew: string;
  note: string;
  wait: string;
  signIn: string;
  create: string;
  resetCta: string;
  switchRegister: string;
  switchLogin: string;
  forgot: string;
  backToLogin: string;
  resetDone: string;
  badCode: string;
  codeTitle: string;
  codeBody: string;
  codeNext: string;
  signOut: string;
  language: string;
  empty: string;
  short: string;
  mismatch: string;
  exists: string;
  badCredentials: string;
  badEmail: string;
  server: string;
}

const WORDS: Record<Lang, AuthWords> = {
  hinglish: {
    eyebrow: "ASHA-Voice · account",
    accountOption: "Account option",
    login: "Log in",
    register: "New account",
    titleLogin: "Email se log in",
    titleRegister: "Naya account banayein",
    titleReset: "Password reset karein",
    hint: "Aapke records aapke account se jude rehte hain. Isi account se kisi bhi phone par wahi records milenge. 4-digit PIN sirf is phone ka lock hai.",
    hintReset:
      "Account ka email aur sign-up par mila 8-akshar ka recovery code bharein. Naya password server par lagte hi har phone par wahi chalega.",
    email: "Email",
    password: "Password",
    confirm: "Password dobara",
    recovery: "Recovery code",
    newPassword: "Naya password",
    confirmNew: "Naya password dobara",
    note: "Internet pehli sign-in aur sync ke liye chahiye. Signed-in hone par offline cached records khulte hain; naye records online hone par sync hote hain.",
    wait: "Wait…",
    signIn: "Sign in",
    create: "Account banayein",
    resetCta: "Password badlein",
    switchRegister: "Naya account banayein",
    switchLogin: "Pehle se account hai? Sign in",
    forgot: "Password bhool gaye?",
    backToLogin: "Log in par wapas",
    resetDone: "Password badal gaya. Ab naye password se sign in karein.",
    badCode: "Email ya recovery code galat hai.",
    codeTitle: "Recovery code sambhal ke rakhein",
    codeBody:
      "Password bhoolne par yahi code kaam aayega. Ye sirf ek baar dikhta hai. Isi phone par note kar lein.",
    codeNext: "Samajh gaya, shuru karein",
    signOut: "Sign out",
    language: "Language",
    empty: "Email aur password bharein.",
    short: "Password kam se kam 8 characters ka rakhein.",
    mismatch: "Dono password ek jaise nahi hain.",
    exists: "Is email se account pehle se hai. Sign in karein.",
    badCredentials: "Email ya password galat hai.",
    badEmail: "Email sahi format mein likhein.",
    server: "Internet se connection nahi bana. Internet check karein.",
  },
  en: {
    eyebrow: "ASHA-Voice · account",
    accountOption: "Account option",
    login: "Log in",
    register: "New account",
    titleLogin: "Log in with email",
    titleRegister: "Create a new account",
    titleReset: "Reset your password",
    hint: "Your records stay with your account. The same account shows them on any phone. The 4-digit PIN only locks this phone.",
    hintReset:
      "Enter the account email and the 8-character recovery code you got at sign-up. The new password is set on the server, so it works on every phone.",
    email: "Email",
    password: "Password",
    confirm: "Confirm password",
    recovery: "Recovery code",
    newPassword: "New password",
    confirmNew: "Confirm new password",
    note: "Internet is needed for the first sign-in and sync. Once signed in, cached records open offline; new records sync when online.",
    wait: "Please wait…",
    signIn: "Sign in",
    create: "Create account",
    resetCta: "Set new password",
    switchRegister: "Create a new account",
    switchLogin: "Already have an account? Sign in",
    forgot: "Forgot password?",
    backToLogin: "Back to log in",
    resetDone: "Password changed. Sign in with the new password.",
    badCode: "Email or recovery code is incorrect.",
    codeTitle: "Keep your recovery code",
    codeBody:
      "This code resets your password if you forget it. It is shown once. Note it on this phone.",
    codeNext: "I saved it, continue",
    signOut: "Sign out",
    language: "Language",
    empty: "Enter your email and password.",
    short: "Use a password of at least 8 characters.",
    mismatch: "The two passwords do not match.",
    exists: "An account already uses this email. Sign in instead.",
    badCredentials: "Email or password is incorrect.",
    badEmail: "Enter a valid email address.",
    server: "Could not connect to the internet. Check your connection.",
  },
  hi: {
    eyebrow: "ASHA-Voice · खाता",
    accountOption: "खाते का विकल्प",
    login: "लॉग इन",
    register: "नया खाता",
    titleLogin: "ईमेल से लॉग इन करें",
    titleRegister: "नया खाता बनाएँ",
    titleReset: "पासवर्ड रीसेट करें",
    hint: "आपके रिकॉर्ड आपके खाते से जुड़े रहते हैं। उसी खाते से किसी भी फ़ोन पर वही रिकॉर्ड मिलेंगे। 4-अंकों का PIN सिर्फ इस फ़ोन का लॉक है।",
    hintReset:
      "खाते का ईमेल और साइन-अप पर मिला 8 अक्षरों का रिकवरी कोड भरें। नया पासवर्ड सर्वर पर लगते ही हर फ़ोन पर वही चलेगा।",
    email: "ईमेल",
    password: "पासवर्ड",
    confirm: "पासवर्ड दोबारा",
    recovery: "रिकवरी कोड",
    newPassword: "नया पासवर्ड",
    confirmNew: "नया पासवर्ड दोबारा",
    note: "पहली साइन-इन और सिंक के लिए इंटरनेट चाहिए। साइन-इन के बाद कैश किए रिकॉर्ड ऑफ़लाइन खुलते हैं; नए रिकॉर्ड ऑनलाइन होने पर सिंक होते हैं।",
    wait: "प्रतीक्षा करें…",
    signIn: "साइन इन",
    create: "खाता बनाएँ",
    resetCta: "पासवर्ड बदलें",
    switchRegister: "नया खाता बनाएँ",
    switchLogin: "पहले से खाता है? साइन इन करें",
    forgot: "पासवर्ड भूल गए?",
    backToLogin: "लॉग इन पर वापस जाएँ",
    resetDone: "पासवर्ड बदल गया। अब नए पासवर्ड से साइन इन करें।",
    badCode: "ईमेल या रिकवरी कोड गलत है।",
    codeTitle: "रिकवरी कोड संभाल कर रखें",
    codeBody:
      "पासवर्ड भूलने पर यही कोड काम आएगा। यह सिर्फ़ एक बार दिखता है। इसे इसी फ़ोन पर नोट कर लें।",
    codeNext: "समझ गया, शुरू करें",
    signOut: "साइन आउट",
    language: "भाषा",
    empty: "ईमेल और पासवर्ड भरें।",
    short: "पासवर्ड कम से कम 8 अक्षरों का रखें।",
    mismatch: "दोनों पासवर्ड एक जैसे नहीं हैं।",
    exists: "इस ईमेल से खाता पहले से है। साइन इन करें।",
    badCredentials: "ईमेल या पासवर्ड गलत है।",
    badEmail: "ईमेल सही फ़ॉर्मेट में लिखें।",
    server: "इंटरनेट से संपर्क नहीं हो सका। अपना कनेक्शन जाँचें।",
  },
};

export default function AuthGate({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getToken());
  const [account, setAccount] = useState<Account | null>(() => getAccount());
  const [lang, setLang] = useState<Lang>(() => loadLanguage());
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [recovery, setRecovery] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savedCode, setSavedCode] = useState<string | null>(null);
  const [resetNote, setResetNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const words = WORDS[lang];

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

  const chooseLanguage = (next: Lang) => {
    setLang(next);
    saveLanguage(next);
    setError(null);
    window.dispatchEvent(new CustomEvent<Lang>("asha-language", { detail: next }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) {
      setError(words.empty);
      return;
    }
    if (mode === "register" && password.length < 8) {
      setError(words.short);
      return;
    }
    if (mode === "register" && password !== confirm) {
      setError(words.mismatch);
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
      if (session.recovery_code) setSavedCode(session.recovery_code);
    } catch (failure) {
      if (failure instanceof ApiError) {
        if (failure.status === 409) setError(words.exists);
        else if (failure.status === 401) setError(words.badCredentials);
        else if (failure.status === 422) setError(words.badEmail);
        else setError(words.server);
      } else {
        setError(words.server);
      }
    } finally {
      setBusy(false);
    }
  };

  const recover = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!email.trim() || !recovery.trim()) {
      setError(words.empty);
      return;
    }
    if (newPassword.length < 8) {
      setError(words.short);
      return;
    }
    if (newPassword !== confirm) {
      setError(words.mismatch);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await resetAccountPassword(email, recovery, newPassword);
      setMode("login");
      setPassword("");
      setConfirm("");
      setRecovery("");
      setNewPassword("");
      setResetNote(result.recovery_code);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        setError(words.badCode);
      } else if (failure instanceof ApiError && failure.status === 422) {
        setError(words.short);
      } else {
        setError(words.server);
      }
    } finally {
      setBusy(false);
    }
  };

  // The recovery code is shown once. If the worker closes the app first, an
  // admin can still reset the password from the admin screen.
  if (token && savedCode) {
    return (
      <div className="gate" lang={lang === "hi" ? "hi" : undefined}>
        <div className="gate__card">
          <p className="gate__eyebrow">{words.eyebrow}</p>
          <h1 className="gate__title">{words.codeTitle}</h1>
          <p className="gate__hint">{words.codeBody}</p>
          <p className="gate__code">
            <code>{savedCode}</code>
          </p>
          <button
            type="button"
            className="pill pill--solid gate__submit"
            onClick={() => setSavedCode(null)}
          >
            {words.codeNext}
          </button>
        </div>
      </div>
    );
  }

  if (token) {
    return (
      <>
        {account ? (
          <div className="accountbar">
            <span>{account.email}</span>
            <LanguageSwitch lang={lang} label={words.language} onChange={chooseLanguage} />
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
                  setMode("login");
                  setResetNote(null);
                })();
              }}
            >
              {words.signOut}
            </button>
          </div>
        ) : null}
        {children}
      </>
    );
  }

  return (
    <div className="gate" lang={lang === "hi" ? "hi" : undefined}>
      <form className="gate__card" onSubmit={mode === "reset" ? recover : submit}>
        <div className="gate__top">
          <p className="gate__eyebrow">{words.eyebrow}</p>
          <LanguageSwitch lang={lang} label={words.language} onChange={chooseLanguage} />
        </div>
        {mode === "reset" ? null : (
          <div className="authmodes" role="tablist" aria-label={words.accountOption}>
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
              {words.login}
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
              {words.register}
            </button>
          </div>
        )}
        <h1 className="gate__title">
          {mode === "login"
            ? words.titleLogin
            : mode === "register"
              ? words.titleRegister
              : words.titleReset}
        </h1>
        <p className="gate__hint">{mode === "reset" ? words.hintReset : words.hint}</p>

        <label className="gate__field">
          <span>{words.email}</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            inputMode="email"
            required
          />
        </label>

        {mode === "reset" ? (
          <>
            <label className="gate__field">
              <span>{words.recovery}</span>
              <input
                value={recovery}
                onChange={(event) => setRecovery(event.target.value.toUpperCase())}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="XXXX-XXXX"
                required
              />
            </label>
            <label className="gate__field">
              <span>{words.newPassword}</span>
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>
            <label className="gate__field">
              <span>{words.confirmNew}</span>
              <input
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>
          </>
        ) : (
          <>
            <label className="gate__field">
              <span>{words.password}</span>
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
                <span>{words.confirm}</span>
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
          </>
        )}

        <p className="gate__note">{words.note}</p>
        {resetNote ? (
          <div className="gate__resetnote" role="status">
            <p>{words.resetDone}</p>
            <p>
              {words.codeTitle}: <code>{resetNote}</code>
            </p>
          </div>
        ) : null}
        {error ? (
          <p className="alert alert--quiet" role="alert">
            {error}
          </p>
        ) : null}

        <button type="submit" className="pill pill--solid gate__submit" disabled={busy}>
          {busy
            ? words.wait
            : mode === "login"
              ? words.signIn
              : mode === "register"
                ? words.create
                : words.resetCta}
        </button>
        {mode === "reset" ? (
          <button
            type="button"
            className="linkbtn gate__forgot"
            onClick={() => {
              setMode("login");
              setError(null);
              setPassword("");
              setConfirm("");
            }}
          >
            {words.backToLogin}
          </button>
        ) : (
          <>
            {mode === "login" ? (
              <button
                type="button"
                className="linkbtn gate__forgot"
                onClick={() => {
                  setMode("reset");
                  setError(null);
                  setResetNote(null);
                  setConfirm("");
                  setNewPassword("");
                }}
              >
                {words.forgot}
              </button>
            ) : null}
            <button
              type="button"
              className="linkbtn gate__forgot"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setError(null);
              }}
            >
              {mode === "login" ? words.switchRegister : words.switchLogin}
            </button>
          </>
        )}
        <div className="gate__install">
          <InstallApp lang={lang} />
        </div>
      </form>
    </div>
  );
}
