import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import {
  ApiError,
  fetchMe,
  loginAccount,
  logoutAccount,
  registerAccount,
} from "../api/client";
import type { Lang } from "../api/types";
import InstallApp from "./InstallApp";
import {
  clearSession,
  getAccount,
  getToken,
  saveSession,
  type Account,
} from "../lib/auth";
import {
  LANGUAGE_LABELS,
  loadLanguage,
  saveLanguage,
} from "../lib/language";

type Mode = "login" | "register";

interface AuthWords {
  eyebrow: string;
  accountOption: string;
  login: string;
  register: string;
  titleLogin: string;
  titleRegister: string;
  hint: string;
  email: string;
  password: string;
  confirm: string;
  note: string;
  wait: string;
  signIn: string;
  create: string;
  switchRegister: string;
  switchLogin: string;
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
    hint: "Account se records HF server par scoped rehte hain. Isi account se kisi bhi phone par wahi records milenge. 4-digit PIN sirf is phone ka lock hai.",
    email: "Email",
    password: "Password",
    confirm: "Password dobara",
    note: "Internet pehli sign-in aur sync ke liye chahiye. Signed-in hone par offline cached records khulte hain; naye records online hone par sync hote hain.",
    wait: "Wait…",
    signIn: "Sign in",
    create: "Account banayein",
    switchRegister: "Naya account banayein",
    switchLogin: "Pehle se account hai? Sign in",
    signOut: "Sign out",
    language: "Language",
    empty: "Email aur password bharein.",
    short: "Password kam se kam 8 characters ka rakhein.",
    mismatch: "Dono password ek jaise nahi hain.",
    exists: "Is email se account pehle se hai. Sign in karein.",
    badCredentials: "Email ya password galat hai.",
    badEmail: "Email sahi format mein likhein.",
    server: "Server se baat nahi ho payi. Internet check karein.",
  },
  en: {
    eyebrow: "ASHA-Voice · account",
    accountOption: "Account option",
    login: "Log in",
    register: "New account",
    titleLogin: "Log in with email",
    titleRegister: "Create a new account",
    hint: "Records are scoped to your account on the HF server. The same account shows them on any phone. The 4-digit PIN only locks this phone.",
    email: "Email",
    password: "Password",
    confirm: "Confirm password",
    note: "Internet is needed for the first sign-in and sync. Once signed in, cached records open offline; new records sync when online.",
    wait: "Please wait…",
    signIn: "Sign in",
    create: "Create account",
    switchRegister: "Create a new account",
    switchLogin: "Already have an account? Sign in",
    signOut: "Sign out",
    language: "Language",
    empty: "Enter your email and password.",
    short: "Use a password of at least 8 characters.",
    mismatch: "The two passwords do not match.",
    exists: "An account already uses this email. Sign in instead.",
    badCredentials: "Email or password is incorrect.",
    badEmail: "Enter a valid email address.",
    server: "Could not reach the server. Check your internet connection.",
  },
  hi: {
    eyebrow: "ASHA-Voice · खाता",
    accountOption: "खाते का विकल्प",
    login: "लॉग इन",
    register: "नया खाता",
    titleLogin: "ईमेल से लॉग इन करें",
    titleRegister: "नया खाता बनाएँ",
    hint: "रिकॉर्ड HF सर्वर पर आपके खाते तक सीमित रहते हैं। उसी खाते से किसी भी फ़ोन पर वही रिकॉर्ड मिलेंगे। 4-अंकों का PIN सिर्फ इस फ़ोन का लॉक है।",
    email: "ईमेल",
    password: "पासवर्ड",
    confirm: "पासवर्ड दोबारा",
    note: "पहली साइन-इन और सिंक के लिए इंटरनेट चाहिए। साइन-इन के बाद कैश किए रिकॉर्ड ऑफ़लाइन खुलते हैं; नए रिकॉर्ड ऑनलाइन होने पर सिंक होते हैं।",
    wait: "प्रतीक्षा करें…",
    signIn: "साइन इन",
    create: "खाता बनाएँ",
    switchRegister: "नया खाता बनाएँ",
    switchLogin: "पहले से खाता है? साइन इन करें",
    signOut: "साइन आउट",
    language: "भाषा",
    empty: "ईमेल और पासवर्ड भरें।",
    short: "पासवर्ड कम से कम 8 अक्षरों का रखें।",
    mismatch: "दोनों पासवर्ड एक जैसे नहीं हैं।",
    exists: "इस ईमेल से खाता पहले से है। साइन इन करें।",
    badCredentials: "ईमेल या पासवर्ड गलत है।",
    badEmail: "ईमेल सही फ़ॉर्मेट में लिखें।",
    server: "सर्वर से संपर्क नहीं हो सका। इंटरनेट जाँचें।",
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
      <form className="gate__card" onSubmit={submit}>
        <div className="gate__top">
          <p className="gate__eyebrow">{words.eyebrow}</p>
          <div className="gatelang" role="group" aria-label={words.language}>
            {(["hinglish", "hi", "en"] as Lang[]).map((value) => (
              <button
                key={value}
                type="button"
                className="pill pill--outline pill--tight"
                aria-pressed={lang === value}
                lang={value === "hi" ? "hi" : undefined}
                onClick={() => chooseLanguage(value)}
              >
                {LANGUAGE_LABELS[value]}
              </button>
            ))}
          </div>
        </div>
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
        <h1 className="gate__title">
          {mode === "login" ? words.titleLogin : words.titleRegister}
        </h1>
        <p className="gate__hint">{words.hint}</p>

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

        <p className="gate__note">{words.note}</p>
        {error ? (
          <p className="alert alert--quiet" role="alert">
            {error}
          </p>
        ) : null}

        <button type="submit" className="pill pill--solid gate__submit" disabled={busy}>
          {busy ? words.wait : mode === "login" ? words.signIn : words.create}
        </button>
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
        <div className="gate__install">
          <InstallApp lang={lang} />
        </div>
      </form>
    </div>
  );
}
