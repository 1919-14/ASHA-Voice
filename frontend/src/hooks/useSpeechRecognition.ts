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

export interface StartOptions {
  /**
   * Keep the microphone open between phrases until `stop()` is called. A pause to
   * think then restarts the recogniser instead of ending the visit capture.
   */
  keepListening?: boolean;
  /** Override how long to wait for the first word before a no-speech failure. */
  noSpeechMs?: number;
}

export interface UseSpeechRecognition {
  supported: boolean;
  listening: boolean;
  /** Live partial transcript for the Listening screen. */
  interim: string;
  failure: SpeechFailure | null;
  start: (options?: StartOptions) => void;
  stop: () => void;
  reset: () => void;
}

const DEFAULT_SILENCE_MS = 2000;
const DEFAULT_NO_SPEECH_MS = 4000;
/** Chrome needs a beat between sessions before start() is legal again. */
const RESTART_MS = 300;

/**
 * Microphone capture with the browser's own engine.
 *
 * Deliberately thin: it reports what the browser said and stops. No confidence is
 * invented, and the utterance-level number is passed through unchanged.
 *
 * With `keepListening`, each final phrase is reported but listening does not end:
 * the session restarts after a pause, so the caller decides when the worker is done
 * rather than the browser deciding at the first comma.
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
  const restartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heardSpeech = useRef(false);
  const stoppedByUser = useRef(false);
  const keepListening = useRef(false);
  /** One silence is one failure: the timer, onerror and onend can all fire. */
  const failureFired = useRef(false);

  const supported = getRecognitionConstructor() !== null;

  const clearTimers = useCallback(() => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    if (noSpeechTimer.current) clearTimeout(noSpeechTimer.current);
    if (restartTimer.current) clearTimeout(restartTimer.current);
    silenceTimer.current = null;
    noSpeechTimer.current = null;
    restartTimer.current = null;
  }, []);

  const finishWithFailure = useCallback(
    (reason: SpeechFailure) => {
      if (failureFired.current) return;
      failureFired.current = true;
      keepListening.current = false;
      stoppedByUser.current = true;
      clearTimers();
      setFailure(reason);
      setListening(false);
      onFailure?.(reason);
    },
    [clearTimers, onFailure],
  );

  const stop = useCallback(() => {
    stoppedByUser.current = true;
    keepListening.current = false;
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

  const start = useCallback(
    (options?: StartOptions) => {
      const Constructor = getRecognitionConstructor();
      if (!Constructor) {
        setFailure("unsupported");
        onFailure?.("unsupported");
        return;
      }

      reset();
      clearTimers();
      heardSpeech.current = false;
      stoppedByUser.current = false;
      failureFired.current = false;
      keepListening.current = options?.keepListening ?? false;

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

        if (silenceTimer.current) clearTimeout(silenceTimer.current);
        silenceTimer.current = setTimeout(() => recognition.stop(), silenceMs);

        const final = parseFinalResult(event);
        if (final) {
          clearTimers();
          setInterim("");
          onResult(final);
          if (!keepListening.current) {
            setListening(false);
          }
          // With keepListening the session end (onend) restarts the microphone.
          return;
        }

        setInterim(live.trim());
      };

      recognition.onerror = (event) => {
        // A user-initiated stop can surface as "aborted"; that is not a failure.
        if (stoppedByUser.current && event.error === "aborted") {
          setListening(false);
          return;
        }

        // A pause is not a failure while we are deliberately keeping the mic open.
        if (
          keepListening.current &&
          heardSpeech.current &&
          (event.error === "no-speech" || event.error === "aborted")
        ) {
          return;
        }

        finishWithFailure(mapSpeechError(event.error));
      };

      recognition.onend = () => {
        if (stoppedByUser.current) {
          setListening(false);
          return;
        }

        if (keepListening.current) {
          if (!heardSpeech.current) {
            finishWithFailure("no-speech");
            return;
          }

          // The browser ended the session at a pause. Keep the worker on the same
          // screen and reopen the microphone so the next sentence is not lost.
          setListening(true);
          restartTimer.current = setTimeout(() => {
            if (stoppedByUser.current) return;
            try {
              recognition.start();
            } catch {
              // Already running: nothing to restart.
            }
          }, RESTART_MS);
          return;
        }

        setListening(false);
        if (!heardSpeech.current) {
          finishWithFailure("no-speech");
        }
      };

      noSpeechTimer.current = setTimeout(() => {
        if (!heardSpeech.current) {
          recognition.stop();
          finishWithFailure("no-speech");
        }
      }, options?.noSpeechMs ?? noSpeechMs);

      recognitionRef.current = recognition;

      try {
        recognition.start();
      } catch {
        // Calling start twice throws InvalidStateError; treat it as already running.
        setListening(true);
      }
    },
    [clearTimers, finishWithFailure, lang, noSpeechMs, onFailure, onResult, reset, silenceMs],
  );

  return { supported, listening, interim, failure, start, stop, reset };
}
