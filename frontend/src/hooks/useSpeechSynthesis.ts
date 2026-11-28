import { useCallback, useEffect, useState } from "react";

import { pickVoice, synthesisLang } from "../lib/speech";

export interface UseSpeechSynthesis {
  /** True when a voice for the requested language exists on this machine. */
  available: boolean;
  speaking: boolean;
  speak: (text: string) => void;
  cancel: () => void;
}

/**
 * Text to speech through the browser.
 *
 * If no voice matches the language, `available` is false and the caller must show
 * the question as large on-screen text. Speaking nothing would leave the worker
 * with no prompt at all, so the fallback is the UI's job and it is explicit here.
 */
export function useSpeechSynthesis(lang: "hi" | "en" | "hinglish"): UseSpeechSynthesis {
  const [available, setAvailable] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      setAvailable(false);
      return;
    }

    const update = () => {
      const voice = pickVoice(window.speechSynthesis.getVoices(), synthesisLang(lang));
      setAvailable(voice !== null);
    };

    update();
    // Chrome loads voices asynchronously and fires this event when ready.
    window.speechSynthesis.addEventListener?.("voiceschanged", update);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", update);
    };
  }, [lang]);

  const cancel = useCallback(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !window.speechSynthesis || !text.trim()) {
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = synthesisLang(lang);

      const voice = pickVoice(window.speechSynthesis.getVoices(), synthesisLang(lang));
      if (voice) utterance.voice = voice;

      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);

      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [lang],
  );

  return { available, speaking, speak, cancel };
}
