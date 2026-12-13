/**
 * Typed wrapper around the API.
 *
 * Every call is same-origin and relative: nginx serves the build and proxies
 * /api, so there is no base URL to configure and no key to supply.
 *
 * Mock mode exists for UI work only and is off unless the build sets
 * VITE_USE_MOCKS=true. The default build always calls the real backend.
 */

import { mockAnswer, mockExtract } from "../mocks/fixtures";
import { authHeaders, type Account } from "../lib/auth";
import { withoutLocalLocation } from "../lib/location";
import type {
  AnswerRequest,
  AnswerResponse,
  Capabilities,
  ChatMessage,
  ChatResponse,
  DangerRequest,
  DangerResponse,
  ExtractRequest,
  ExtractResponse,
  FedLexicon,
  FedReport,
  Health,
  MetricsResponse,
  QualityResponse,
  RecordsResponse,
  SummaryResponse,
  SyncResponse,
  TranscribeResponse,
  VisitRecord,
} from "./types";

export const USE_MOCKS: boolean = import.meta.env.VITE_USE_MOCKS === "true";

/** HF is the sole backend: the APK and a local frontend can point here. */
export const API_BASE = (import.meta.env.VITE_API_BASE ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { Accept: "application/json", ...authHeaders(), ...init?.headers },
  });

  if (!response.ok) {
    throw new ApiError(`Request to ${path} failed with ${response.status}`, response.status);
  }

  return (await response.json()) as T;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return requestJson<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function fetchHealth(): Promise<Health> {
  return requestJson<Health>("/api/health");
}

/* ------------------------------ accounts ------------------------------ */

export interface AuthSession {
  token: string;
  user: Account;
  // Returned once at sign-up; only its hash is kept on the server.
  recovery_code?: string | null;
}

export interface AuthResetResult {
  user: Account;
  recovery_code: string;
}

export function registerAccount(email: string, password: string): Promise<AuthSession> {
  return postJson<AuthSession>("/api/auth/register", { email, password });
}

/**
 * Set a new password with the account's recovery code.
 *
 * The server drops every session, so the new password is the one that works on
 * the Space and in the app.
 */
export function resetAccountPassword(
  email: string,
  recoveryCode: string,
  newPassword: string,
): Promise<AuthResetResult> {
  return postJson<AuthResetResult>("/api/auth/reset", {
    email,
    recovery_code: recoveryCode,
    new_password: newPassword,
  });
}

export function loginAccount(email: string, password: string): Promise<AuthSession> {
  return postJson<AuthSession>("/api/auth/login", { email, password });
}

export function fetchMe(): Promise<Account> {
  return requestJson<Account>("/api/auth/me");
}

export function logoutAccount(): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
}

export async function extractVisit(request: ExtractRequest): Promise<ExtractResponse> {
  if (USE_MOCKS) return mockExtract(request);
  return postJson<ExtractResponse>("/api/extract", request);
}

export async function classifyAnswer(request: AnswerRequest): Promise<AnswerResponse> {
  if (USE_MOCKS) return mockAnswer(request);
  return postJson<AnswerResponse>("/api/answer", request);
}

/**
 * Re-evaluate the danger rules on the confirmed values.
 *
 * Extraction alerts describe the values as first heard; a correction can make a
 * value dangerous. Called once, after verification and before saving.
 */
export function checkDanger(request: DangerRequest): Promise<DangerResponse> {
  if (USE_MOCKS) return Promise.resolve({ danger_alerts: [] });
  return postJson<DangerResponse>("/api/danger", request);
}

/* ------------------------------ records ------------------------------ */

export function postSync(records: VisitRecord[]): Promise<SyncResponse> {
  // WF-C4: precise device location never leaves this phone. The sync shape is
  // unchanged for every other field.
  const remote = records.map(withoutLocalLocation);
  return postJson<SyncResponse>("/api/records/sync", { records: remote });
}

export function fetchRecords(): Promise<RecordsResponse> {
  return requestJson<RecordsResponse>("/api/records");
}

export function fetchMetrics(): Promise<MetricsResponse> {
  return requestJson<MetricsResponse>("/api/metrics");
}

export function postFedReport(report: FedReport): Promise<{ accepted: number }> {
  return requestJson<{ accepted: number }>("/api/fed/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report),
  });
}

export function fetchFedLexicon(): Promise<FedLexicon> {
  return requestJson<FedLexicon>("/api/fed/lexicon");
}

export function fetchQuality(): Promise<QualityResponse> {
  return requestJson<QualityResponse>("/api/quality");
}

/* ------------------------------ optional AI ------------------------------ */

export function fetchCapabilities(): Promise<Capabilities> {
  return requestJson<Capabilities>("/api/capabilities");
}

export async function transcribeAudio(
  blob: Blob,
  lang: string,
  text?: string,
): Promise<TranscribeResponse> {
  const form = new FormData();
  form.append("audio", blob, "note.webm");
  form.append("lang", lang);
  // The browser transcript lets the server compare both readings of the name.
  if (text?.trim()) form.append("text", text.slice(0, 1000));
  const response = await fetch(`${API_BASE}/api/transcribe`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  if (!response.ok) {
    throw new ApiError(`Transcription failed with ${response.status}`, response.status);
  }
  return (await response.json()) as TranscribeResponse;
}

/* ------------------------------ in-app helper ------------------------------ */

/**
 * Ask the helper one question.
 *
 * Only the conversation and the names of the current screen and field are sent.
 * No transcript, patient name, phone number or RCH ID goes with it.
 */
export function sendChat(
  messages: ChatMessage[],
  lang: string,
  screen: string,
  phase: string,
  focus: string,
): Promise<ChatResponse> {
  return postJson<ChatResponse>("/api/chat", { messages, lang, screen, phase, focus });
}

export function fetchSummary(
  fields: Record<string, unknown>,
  visitKind: string,
  transcript: string,
  lang: string,
): Promise<SummaryResponse> {
  return postJson<SummaryResponse>("/api/summarize", {
    fields,
    visit_kind: visitKind,
    transcript: transcript.slice(0, 1000),
    lang,
  });
}

export function updateRecord(
  id: string,
  patch: {
    fields?: VisitRecord["fields"];
    summary?: string;
    corrections?: number;
    conditions_active?: string[];
    open_issues?: VisitRecord["open_issues"];
  },
): Promise<{ id: string; updated: boolean }> {
  return requestJson<{ id: string; updated: boolean }>(`/api/records/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}
