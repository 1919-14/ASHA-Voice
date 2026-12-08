import type { AlternativeInput, Lang, NoiseLevel } from "../api/types";
import type { FailedNote } from "./db";

/** A failed note gets a stable local id; it never needs a server round trip. */
export function newFailedId(now: number = Date.now()): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `failed_${now.toString(36)}_${random}`;
}

export function buildFailedNote(input: {
  transcript: string;
  alternatives?: AlternativeInput[];
  lang: Lang;
  noise: NoiseLevel;
  asrConfidence: number | null;
  workerId: string;
  now?: number;
}): FailedNote {
  const now = input.now ?? Date.now();
  return {
    id: newFailedId(now),
    worker_id: input.workerId,
    created_at: new Date(now).toISOString(),
    transcript: input.transcript,
    alternatives: input.alternatives ?? [],
    lang: input.lang,
    noise_level: input.noise,
    asr_confidence: input.asrConfidence,
    review_status: "needs_review",
    attempts: 1,
  };
}
