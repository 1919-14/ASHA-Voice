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
import type {
  AnswerRequest,
  AnswerResponse,
  DangerRequest,
  DangerResponse,
  ExtractRequest,
  ExtractResponse,
  Health,
  MetricsResponse,
  RecordsResponse,
  SyncResponse,
  VisitRecord,
} from "./types";

export const USE_MOCKS: boolean = import.meta.env.VITE_USE_MOCKS === "true";

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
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
  return postJson<SyncResponse>("/api/records/sync", { records });
}

export function fetchRecords(): Promise<RecordsResponse> {
  return requestJson<RecordsResponse>("/api/records");
}

export function fetchMetrics(): Promise<MetricsResponse> {
  return requestJson<MetricsResponse>("/api/metrics");
}
