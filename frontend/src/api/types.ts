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
  /** DYNAMIC: labels supplied by the measurement registry; absent on old payloads. */
  label_en?: string | null;
  label_hinglish?: string | null;
  unit?: string | null;
  value: unknown;
  display: string;
  confidence: number;
  status: Status;
  reasons: string[];
  needs_readback: boolean;
  /** Additive (POL-1): calibrated probability, null when no mapping is loaded. */
  prob_correct?: number | null;
  /** Additive (ARB): `rules`, `gliner` or `llm`; absent on older payloads. */
  decided_by?: string;
}

export interface ReadbackOut {
  field: string;
  prompt_hinglish: string;
  prompt_en: string;
  priority: number;
  /** Additive (PROD-1): why this field is being asked. Optional for old payloads. */
  why_hinglish?: string;
  why_en?: string;
  /** Additive (PROD-4): a missing-condition ask may be declined with a reason. */
  skippable?: boolean;
  /** POL-4: a green field sampled for a random audit, presented identically. */
  audit?: boolean;
  /** Additive (OPEN-1): "open_issue_followup" for an earlier visit's illness. */
  reason?: string | null;
}

/** Additive (OPEN-1): an episodic illness that is still being followed up. */
export interface OpenIssue {
  code: string;
  opened_at: string;
  last_asked_at?: string | null;
  missing_fields: string[];
  status: "open" | "resolved" | "snoozed";
}

export interface TrendNotice {
  field: string;
  reason_code: string;
  previous: string;
  current: string;
  message_hinglish: string;
  message_en: string;
}

export interface DangerAlert {
  rule_id: string;
  message_hinglish: string;
  message_en: string;
  matched_fields: string[];
  reviewed_by_clinician: boolean;
  /** Additive (WF-A3): old payloads omit this and are treated as an alert. */
  severity?: "alert" | "note";
}

export interface DangerRequest {
  fields: Record<string, unknown>;
  visit_kind: string;
}

export interface DangerResponse {
  danger_alerts: DangerAlert[];
}

/** One real call a request made, returned only when `trace` is asked for. */
export interface TraceStep {
  stage: string;
  method?: string;
  url?: string;
  http_status?: number;
  status?: string;
  model?: string;
  ms?: number;
  summary?: string;
  request_body?: unknown;
  output?: unknown;
}

export interface ExtractMeta {
  visit_kind: string;
  readback_cap: number;
  thresholds: { green: number; amber: number };
  /** Additive: "rules" or "rules+llm". */
  engine?: string;
  llm_status?: string;
  /** Additive: the patient was named only by relation, e.g. "Ramesh ki wife". */
  kin_reference?: { head: string | null; relation: string } | null;
  /** Additive (PROD-4): the patient's active conditions after this note. */
  conditions_active?: string[];
  conditions_resolved?: string[];
  /** Additive (OPEN-1): episodic illnesses still open after this note. */
  open_issues?: OpenIssue[];
  open_issues_resolved?: string[];
  /** Additive (GLNR/ARB): what the semantic tier did. */
  tiers_used?: string[];
  gliner_status?: string;
  gliner_conflicts?: number;
  track?: string;
  /** Additive (UTH): present only when the request asked for a trace. */
  trace?: TraceStep[];
}

export interface Capabilities {
  llm: boolean;
  stt: boolean;
  /** Additive: the in-app helper, on when its own key is set. */
  chat?: boolean;
  llm_model: string;
  stt_model: string;
  chat_model?: string;
}

/** One helper message. The server accepts `user` and `assistant` only. */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatResponse {
  reply: string;
  engine: string;
  llm_status: string;
}

/** The patient's name as each engine heard it on the same clip. */
export interface NameCheck {
  browser_name: string | null;
  whisper_name: string | null;
  agree: boolean;
}

export interface TranscribeResponse {
  text: string;
  language: string | null;
  asr_confidence: number | null;
  engine: string;
  /** Present only when the request carried the browser transcript. */
  name_check?: NameCheck | null;
}

export interface SummaryResponse {
  summary: string;
  engine: string;
  llm_status: string;
}

export interface ExtractResponse {
  normalized_transcript: string;
  fields: FieldOut[];
  readback_plan: ReadbackOut[];
  /** Additive (PROD-2): cross-visit consistency notices, not danger alerts. */
  trend_notices?: TrendNotice[];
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
/** The same patient's last saved visit; the server ignores it for a different patient. */
export interface PriorVisit {
  name?: string | null;
  village?: string | null;
  conditions?: string[];
  /** Additive (OPEN-1): episodic illnesses still open at the last visit. */
  open_issues?: OpenIssue[];
  bp?: { sys: number; dia: number } | null;
  blood_sugar?: number | null;
}

/** FED-1: local corrections sent with a request. Optional and additive. */
export interface FedEntry {
  key: string;
  kind: string;
  count: number;
}

export interface FedReport {
  device_id: string;
  epsilon: number;
  entries: FedEntry[];
}

export interface FedLexiconEntry {
  key: string;
  kind: string;
  devices: number;
  count: number;
}

export interface FedLexicon {
  entries: FedLexiconEntry[];
  devices: number;
  threshold: number;
  note: string;
}

export interface LexiconHints {
  aliases: Record<string, string>;
  names: string[];
  villages: string[];
  corrections: Record<string, number>;
}

export interface ExtractRequest {
  transcript: string;
  alternatives?: AlternativeInput[] | undefined;
  asr_confidence?: number | undefined;
  lang: Lang;
  noise_level: NoiseLevel;
  today: string;
  prior?: PriorVisit | undefined;
  lexicon_hints?: LexiconHints | undefined;
  /** Additive (UTH): ask the server to return the calls it made. */
  trace?: boolean;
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

/* ------------------------------------------------------------------ */
/* Records: an extension beyond the supplied contract.                 */
/* See docs/RECORDS_API.md; the backend enforces the same shapes.       */
/* ------------------------------------------------------------------ */

export interface RecordField {
  name: string;
  label_en?: string | null;
  label_hinglish?: string | null;
  unit?: string | null;
  value: unknown;
  display: string;
  status: string;
  corrected: boolean;
}

export interface RecordStats {
  audits: number;
  audit_errors: number;
}

/** POL-4: estimated silent error among accepted fields. */
export interface QualityResponse {
  audits: number;
  audit_errors: number;
  estimated_error_rate: number | null;
  wilson_low: number | null;
  wilson_high: number | null;
  sample_size: number;
  recent_sample_size: number;
  drift: boolean;
}

/** WF-C4: precise device location, stored only on this phone. */
export interface LocalLocation {
  lat: number;
  lng: number;
  accuracy_m: number | null;
  captured_at: string;
}

export interface VisitRecord {
  id: string;
  /** Device-local worker scope. Stripped from sync like local_location. */
  worker_id?: string;
  /** WF-B1: device-local patient link; never required by the server. */
  patient_id?: string;
  /** WF-C4: local-only; stripped before every sync payload. */
  local_location?: LocalLocation;
  saved_at: string;
  visit_kind: string;
  transcript: string;
  lang: string;
  noise_level: string;
  asr_confidence: number | null;
  fields: RecordField[];
  /** PROD-4: the patient's conditions after this visit. */
  conditions_active?: string[];
  /** Additive (OPEN-1): episodic illnesses still open after this visit. */
  open_issues?: OpenIssue[];
  /** PROD-4: questions the worker declined, with the reason she gave. */
  skipped?: { field: string; reason: string }[];
  corrections: number;
  /** POL-4: audit questions asked on this visit and how many were wrong. */
  stats?: RecordStats;
  readbacks: number;
  alerts: string[];
  duration_ms: number | null;
  summary?: string;
  /** Still needs to reach the server. */
  pending: boolean;
  /** Why the server refused it, when it did. */
  sync_error: string | null;
}

export interface RecordSaved {
  id: string;
  created: boolean;
}

export interface SyncResponse {
  accepted: string[];
  rejected: { id: string; reasons: string[] }[];
}

export interface StoredRecord extends Omit<VisitRecord, "pending" | "sync_error"> {
  received_at: string;
}

export interface RecordsResponse {
  records: StoredRecord[];
  count: number;
}

export interface MetricsResponse {
  records: number;
  fields: number;
  fields_auto_accepted: number;
  fields_readback: number;
  corrections: number;
  visits_with_danger: number;
  median_seconds: number | null;
}
