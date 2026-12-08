import type { Lang } from "../api/types";

const KEY = "asha-voice-lang";
const LANGS: readonly Lang[] = ["hinglish", "hi", "en"];

/** The language chosen before sign-in also drives the worker app after sign-in. */
export function loadLanguage(): Lang {
  if (typeof window === "undefined") return "hinglish";
  try {
    const saved = window.localStorage.getItem(KEY);
    return LANGS.includes(saved as Lang) ? (saved as Lang) : "hinglish";
  } catch {
    return "hinglish";
  }
}

export function saveLanguage(lang: Lang): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, lang);
  } catch {
    // A private browser that refuses storage still keeps the in-memory choice.
  }
  document.documentElement.lang = lang === "hi" ? "hi" : "en";
}

export const LANGUAGE_LABELS: Record<Lang, string> = {
  hinglish: "Hinglish",
  hi: "हिंदी",
  en: "English",
};
