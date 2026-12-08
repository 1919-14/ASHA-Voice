import { useEffect, useState } from "react";

import type { Lang } from "../api/types";

/** Filled by the Android workflow and attached to the latest GitHub release. */
export const APK_URL =
  "https://github.com/1919-14/ASHA-Voice/releases/latest/download/asha-voice.apk";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const WORDS: Record<
  Lang,
  {
    button: string;
    title: string;
    hint: string;
    browser: string;
    apk: string;
    apkNote: string;
    close: string;
    installed: string;
  }
> = {
  hinglish: {
    button: "App install",
    title: "ASHA-Voice app",
    hint: "Phone par icon bana kar kholein. Browser install na dikhaye to APK download karein.",
    browser: "Browser se install karein",
    apk: "Android APK download",
    apkNote: "Demo debug APK. Install karte waqt 'unknown apps' ki permission chahiye hogi.",
    close: "Band karein",
    installed: "App already installed hai.",
  },
  en: {
    button: "Install app",
    title: "ASHA-Voice app",
    hint: "Add an icon to the phone. If the browser does not offer install, download the APK.",
    browser: "Install from browser",
    apk: "Download Android APK",
    apkNote: "Demo debug APK. Android will ask permission to install from unknown apps.",
    close: "Close",
    installed: "The app is already installed.",
  },
  hi: {
    button: "ऐप इंस्टॉल",
    title: "ASHA-Voice ऐप",
    hint: "फ़ोन पर आइकन बनाकर खोलें। ब्राउज़र इंस्टॉल न दिखाए तो APK डाउनलोड करें।",
    browser: "ब्राउज़र से इंस्टॉल करें",
    apk: "Android APK डाउनलोड",
    apkNote: "डेमो debug APK। इंस्टॉल के लिए 'unknown apps' की अनुमति चाहिए होगी।",
    close: "बंद करें",
    installed: "ऐप पहले से इंस्टॉल है।",
  },
};

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export default function InstallApp({ lang }: { lang: Lang }) {
  const words = WORDS[lang];
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [open, setOpen] = useState(false);
  const [installed] = useState(isStandalone);

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
    setOpen(false);
  };

  if (installed) return null;

  return (
    <div className="install">
      <button
        type="button"
        className="pill pill--outline pill--tight install__open"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">↓</span> {words.button}
      </button>

      {open ? (
        <>
          <button
            type="button"
            className="install__backdrop"
            aria-label={words.close}
            onClick={() => setOpen(false)}
          />
          <div
            className="install__panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-title"
          >
          <h2 className="install__title" id="install-title">{words.title}</h2>
          <p className="install__hint">{words.hint}</p>
          {prompt ? (
            <button type="button" className="pill pill--solid" onClick={() => void install()}>
              {words.browser}
            </button>
          ) : (
            <p className="install__hint">
              {lang === "en"
                ? "Chrome menu → Add to Home screen."
                : lang === "hi"
                  ? "Chrome मेनू → Add to Home screen."
                  : "Chrome menu → Add to Home screen."}
            </p>
          )}
          <a className="pill pill--outline" href={APK_URL}>
            {words.apk} ↓
          </a>
          <p className="install__note">{words.apkNote}</p>
          <button type="button" className="linkbtn" onClick={() => setOpen(false)}>
            {words.close}
          </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
