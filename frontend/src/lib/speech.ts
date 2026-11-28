/**
 * Pure helpers for the Web Speech API.
 *
 * Kept out of the hooks so they can be tested in jsdom, where neither
 * SpeechRecognition nor speechSynthesis exists.
 */

export type SpeechFailure = "unsupported" | "denied" | "no-speech" | "network" | "other";

export interface RecognitionResult {
  /** The final transcript, spaces collapsed. */
  transcript: string;
  /** Alternative transcripts with their utterance confidence. */
  alternatives: { text: string; confidence: number }[];
  /** Utterance-level confidence, 0..1. Never per word: the API does not offer that. */
  confidence: number;
}

export function getRecognitionConstructor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getRecognitionConstructor() !== null;
}

/** Map a SpeechRecognition error code to something the UI can explain. */
export function mapSpeechError(code: string): SpeechFailure {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "denied";
    case "no-speech":
      return "no-speech";
    case "network":
      return "network";
    default:
      return "other";
  }
}

/**
 * Pull the final transcript and up to three alternatives out of a result event.
 *
 * Returns null when nothing final has arrived yet, which is the common case while
 * the user is still speaking.
 */
export function parseFinalResult(event: SpeechRecognitionEventLike): RecognitionResult | null {
  let transcript = "";
  const alternatives: { text: string; confidence: number }[] = [];
  let confidence = 0;

  for (let index = event.resultIndex; index < event.results.length; index += 1) {
    const result = event.results[index];
    if (!result || !result.isFinal) continue;

    const best = result[0];
    if (!best) continue;

    const piece = best.transcript.trim();
    if (piece) {
      transcript = transcript ? `${transcript} ${piece}` : piece;
    }

    if (alternatives.length === 0) {
      for (let altIndex = 0; altIndex < result.length && altIndex < 3; altIndex += 1) {
        const alternative = result[altIndex];
        if (alternative) {
          alternatives.push({
            text: alternative.transcript.trim(),
            confidence: alternative.confidence ?? 0,
          });
        }
      }
      confidence = best.confidence ?? 0;
    }
  }

  if (!transcript) return null;
  return { transcript, alternatives, confidence };
}

/**
 * Choose a voice for the requested language.
 *
 * Exact tag match first ("hi-IN"), then any voice for the same primary subtag.
 * Returns null when the machine has no matching voice, so the UI can show the
 * question as large text instead of silently saying nothing.
 */
export function pickVoice(
  voices: readonly SpeechSynthesisVoice[] | null | undefined,
  lang: string,
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const wanted = lang.toLowerCase();
  const primary = wanted.split("-")[0] ?? wanted;

  const exact = voices.find((voice) => voice.lang.toLowerCase() === wanted);
  if (exact) return exact;

  const sameLanguage = voices.find((voice) => {
    const tag = voice.lang.toLowerCase();
    return tag === primary || tag.startsWith(`${primary}-`);
  });
  return sameLanguage ?? null;
}

/** Recogniser language for the app's language toggle. */
export function recognitionLang(lang: "hi" | "en" | "hinglish"): string {
  if (lang === "en") return "en-IN";
  // Chrome recognises Hinglish best with the Hindi model.
  return "hi-IN";
}

/** Synthesis language for the app's language toggle. */
export function synthesisLang(lang: "hi" | "en" | "hinglish"): string {
  return lang === "en" ? "en-IN" : "hi-IN";
}
