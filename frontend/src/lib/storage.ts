/**
 * Persistence.
 *
 * Phase 3 stores finished visits in localStorage so the Saved screen tells the
 * truth. Phase 4 replaces this module with IndexedDB and a sync queue; the rest of
 * the app only calls `saveVisit`.
 */

import type { AnswerResponse, ExtractResponse } from "../api/types";
import type { VisitState } from "../state/visitMachine";

export interface StoredVisit {
  id: string;
  saved_at: string;
  visit_kind: string;
  transcript: string;
  lang: string;
  noise_level: string;
  asr_confidence: number | null;
  fields: { name: string; value: unknown; display: string; status: string }[];
  corrections: number;
  alerts: string[];
}

const VISITS_KEY = "asha:visits";
const DEBUG_KEY = "asha:debug";

function readString(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function buildStoredVisit(state: VisitState): StoredVisit {
  return {
    id: `visit_${Date.now().toString(36)}`,
    saved_at: new Date().toISOString(),
    visit_kind: state.visitKind,
    transcript: state.transcript,
    lang: state.lang,
    noise_level: state.noise,
    asr_confidence: state.asrConfidence ?? null,
    fields: state.fields.map((entry) => ({
      name: entry.field.name,
      value: entry.value,
      display: entry.display,
      status: entry.status,
    })),
    corrections: state.corrections,
    alerts: state.alerts.map((alert) => alert.rule_id),
  };
}

/** Stores the visit. Returns false when the browser refuses to store it. */
export function saveVisit(state: VisitState): boolean {
  try {
    const existing = readString(VISITS_KEY);
    const visits: StoredVisit[] = existing ? (JSON.parse(existing) as StoredVisit[]) : [];
    visits.push(buildStoredVisit(state));
    window.localStorage.setItem(VISITS_KEY, JSON.stringify(visits));
    return true;
  } catch {
    return false;
  }
}

export function loadVisits(): StoredVisit[] {
  try {
    const raw = readString(VISITS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredVisit[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/* Debug control: a dev-only export of what the microphone actually said. */

export function isDebugEnabled(): boolean {
  if (import.meta.env.DEV) return true;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("debug") === "1") return true;
  } catch {
    // URL parsing should never break the app.
  }
  return readString(DEBUG_KEY) === "1";
}

export function setDebugEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(DEBUG_KEY, enabled ? "1" : "0");
  } catch {
    // Nothing to do: the toggle simply will not persist.
  }
}

export interface TranscriptExport {
  text: string;
  alternatives: { text: string; confidence: number }[];
  asr_confidence: number | null;
  lang: string;
}

export interface TranscriptExportInput {
  text: string;
  alternatives?: { text: string; confidence: number }[];
  confidence?: number;
  lang: string;
}

export function transcriptExport(input: TranscriptExportInput): TranscriptExport {
  return {
    text: input.text,
    alternatives: input.alternatives ?? [],
    asr_confidence: input.confidence ?? null,
    lang: input.lang,
  };
}

export type { AnswerResponse, ExtractResponse };
