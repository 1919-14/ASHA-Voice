/**
 * Types mirroring docs/CONTRACT.md.
 *
 * If a shape changes here, the contract and the backend models change in the same
 * commit. Nothing in this file is invented locally.
 */

export type Lang = "hi" | "en" | "hinglish";
export type NoiseLevel = "low" | "high";
export type Status = "green" | "amber" | "red";
export type Intent = "confirm" | "reject" | "correct" | "unclear";

export interface Health {
  status: "ok";
  version: string;
}

export interface FieldOut {
  name: string;
  value: unknown;
  display: string;
  confidence: number;
  status: Status;
  reasons: string[];
  needs_readback: boolean;
}

export interface ReadbackOut {
  field: string;
  prompt_hinglish: string;
  prompt_en: string;
  priority: number;
}

export interface DangerAlert {
  rule_id: string;
  message_hinglish: string;
  message_en: string;
  matched_fields: string[];
  reviewed_by_clinician: boolean;
}

export interface ExtractMeta {
  visit_kind: string;
  readback_cap: number;
  thresholds: { green: number; amber: number };
}

export interface ExtractResponse {
  normalized_transcript: string;
  fields: FieldOut[];
  readback_plan: ReadbackOut[];
  danger_alerts: DangerAlert[];
  meta: ExtractMeta;
}

export interface AlternativeInput {
  text: string;
  confidence?: number;
}

/**
 * Optional members are `| undefined` on purpose: `exactOptionalPropertyTypes` is on,
 * and the caller has an `undefined` in hand when the value did not come from a mic.
 */
export interface ExtractRequest {
  transcript: string;
  alternatives?: AlternativeInput[] | undefined;
  asr_confidence?: number | undefined;
  lang: Lang;
  noise_level: NoiseLevel;
  today: string;
}

export interface AnswerRequest {
  field: string;
  current_value: unknown;
  utterance: string;
  lang: Lang;
}

export interface AnswerResponse {
  intent: Intent;
  value: unknown;
  display: string | null;
}

/** Today's date as the API expects it. */
export function isoToday(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}
