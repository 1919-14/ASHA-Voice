import { useCallback, useEffect, useRef, useState } from "react";

import {
  getRecognitionConstructor,
  mapSpeechError,
  parseFinalResult,
  recognitionLang,
  type RecognitionResult,
  type SpeechFailure,
} from "../lib/speech";

export interface UseSpeechRecognitionOptions {
  lang: "hi" | "en" | "hinglish";
  onResult: (result: RecognitionResult) => void;
  onFailure?: (failure: SpeechFailure) => void;
  /** Silence after speech that ends listening. */
  silenceMs?: number;
  /** No speech at all for this long is a failure, not patience. */
  noSpeechMs?: number;
}

export interface UseSpeechRecognition {
  supported: boolean;
  listening: boolean;
  /** Live partial transcript for the Listening screen. */
  interim: string;
  failure: SpeechFailure | null;
  start: () => void;
  stop: () => void;
  reset: () => void;
}

const DEFAULT_SILENCE_MS = 2000;
const DEFAULT_NO_SPEECH_MS = 4000;

/**
 * Microphone capture with the browser's own engine.
 *
 * Deliberately thin: it reports what the browser said and stops. No confidence is
 * invented, and the utterance-level number is passed through unchanged.
 */
export function useSpeechRecognition({
  lang,
  onResult,
  onFailure,
  silenceMs = DEFAULT_SILENCE_MS,
  noSpeechMs = DEFAULT_NO_SPEECH_MS,
}: UseSpeechRecognitionOptions): UseSpeechRecognition {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [failure, setFailure] = useState<SpeechFailure | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noSpeechTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heardSpeech = useRef(false);
  const stoppedByUser = useRef(false);

  const supported = getRecognitionConstructor() !== null;

  const clearTimers = useCallback(() => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    if (noSpeechTimer.current) clearTimeout(noSpeechTimer.current);
    silenceTimer.current = null;
    noSpeechTimer.current = null;
  }, []);

  const finishWithFailure = useCallback(
    (reason: SpeechFailure) => {
      clearTimers();
      setFailure(reason);
      setListening(false);
      onFailure?.(reason);
    },
    [clearTimers, onFailure],
  );

  const stop = useCallback(() => {
    stoppedByUser.current = true;
    clearTimers();
    recognitionRef.current?.stop();
  }, [clearTimers]);

  const reset = useCallback(() => {
    setFailure(null);
    setInterim("");
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, [clearTimers]);

  const start = useCallback(() => {
    const Constructor = getRecognitionConstructor();
    if (!Constructor) {
      setFailure("unsupported");
      onFailure?.("unsupported");
      return;
    }

    reset();
    heardSpeech.current = false;
    stoppedByUser.current = false;

    const recognition = new Constructor();
    recognition.lang = recognitionLang(lang);
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => setListening(true);

    recognition.onresult = (event) => {
      heardSpeech.current = true;

      // Live text, so the worker can see something is being heard.
      let live = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const first = result?.[0];
        if (first) live += first.transcript;
      }
      setInterim(live.trim());

      if (silenceTimer.current) clearTimeout(silenceTimer.current);
      silenceTimer.current = setTimeout(() => recognition.stop(), silenceMs);

      const final = parseFinalResult(event);
      if (final) {
        clearTimers();
        setListening(false);
        setInterim("");
        onResult(final);
      }
    };

    recognition.onerror = (event) => {
      // A user-initiated stop can surface as "aborted"; that is not a failure.
      if (stoppedByUser.current && event.error === "aborted") {
        setListening(false);
        return;
      }
      finishWithFailure(mapSpeechError(event.error));
    };

    recognition.onend = () => {
      setListening(false);
      if (!heardSpeech.current && !stoppedByUser.current) {
        finishWithFailure("no-speech");
      }
    };

    noSpeechTimer.current = setTimeout(() => {
      if (!heardSpeech.current) {
        recognition.stop();
        finishWithFailure("no-speech");
      }
    }, noSpeechMs);

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      // Calling start twice throws InvalidStateError; treat it as already running.
      setListening(true);
    }
  }, [clearTimers, finishWithFailure, lang, noSpeechMs, onFailure, onResult, reset, silenceMs]);

  return { supported, listening, interim, failure, start, stop, reset };
}
