/**
 * Turning a finished visit into a durable record, plus the dev-only transcript export.
 *
 * Persistence itself lives in `lib/db.ts`; this module only shapes data, so it can be
 * tested without a browser.
 */

import type { PriorVisit, VisitRecord } from "../api/types";
import type { VisitState } from "../state/visitMachine";
import { getWorkerId } from "./patients";
import { getAccount } from "./auth";

const DEBUG_KEY = "asha:debug";

function readString(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** A record id that is unique per device without a server round trip. */
export function newRecordId(now: number = Date.now()): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `visit_${now.toString(36)}_${random}`;
}

/**
 * Build the record the queue will carry.
 *
 * `pending` starts true: the record is stored on the device first and only leaves the
 * queue when the server has answered for it.
 */
/** POL-4: audits in the plan, and audited fields the worker corrected. */
function auditStats(state: VisitState): { audits: number; audit_errors: number } {
  const audited = new Set(
    state.plan.filter((item) => item.audit).map((item) => item.field),
  );
  return {
    audits: audited.size,
    audit_errors: state.fields.filter(
      (entry) => audited.has(entry.field.name) && entry.corrected,
    ).length,
  };
}

export function buildVisitRecord(
  state: VisitState,
  durationMs: number | null,
  now: number = Date.now(),
): VisitRecord {
  return {
    id: newRecordId(now),
    worker_id: getAccount()?.id ?? getWorkerId(),
    saved_at: new Date(now).toISOString(),
    ...(state.localLocation ? { local_location: state.localLocation } : {}),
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
      corrected: entry.corrected,
      label_en: entry.field.label_en ?? null,
      label_hinglish: entry.field.label_hinglish ?? null,
      unit: entry.field.unit ?? null,
    })),
    skipped: state.skipped,
    conditions_active: state.conditionsActive,
    open_issues: state.openIssues,
    stats: auditStats(state),
    corrections: state.corrections,
    // The whole plan is asked before a record can be saved.
    readbacks: state.plan.length,
    alerts: state.alerts.map((alert) => alert.rule_id),
    duration_ms: durationMs,
    summary: "",
    pending: true,
    sync_error: null,
  };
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


/**
 * The previous visit's patient state, sent with the next extraction so the server
 * only asks about a missing reading when this patient actually has the condition.
 * It is the newest record on the device; a different patient is ignored server-side.
 */
export function priorFromRecord(record: VisitRecord | undefined): PriorVisit | null {
  if (!record) return null;
  const value = (name: string) =>
    record.fields.find((entry) => entry.name === name)?.value;
  const text = (name: string) => {
    const raw = value(name);
    return typeof raw === "string" ? raw : null;
  };
  const bp = value("bp");
  const sugar = value("blood_sugar");
  return {
    name: text("name"),
    village: text("village"),
    conditions: record.conditions_active ?? [],
    open_issues: record.open_issues ?? [],
    bp:
      bp && typeof bp === "object" && "sys" in bp && "dia" in bp
        ? { sys: Number(bp.sys), dia: Number(bp.dia) }
        : null,
    blood_sugar: typeof sugar === "number" ? sugar : null,
  };
}
