/**
 * Session metrics, computed from the records actually on this device.
 *
 * Nothing here is a counter that gets incremented somewhere else: every number is
 * derived from the stored rows, so it cannot drift from them.
 */

import type { VisitRecord } from "../api/types";

export interface SessionMetrics {
  records: number;
  fields: number;
  /** Green fields the worker never had to correct. */
  autoAccepted: number;
  /** Questions actually asked. */
  readback: number;
  corrections: number;
  medianSeconds: number | null;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? null;
  const lower = sorted[middle - 1] ?? 0;
  const upper = sorted[middle] ?? 0;
  return (lower + upper) / 2;
}

export function sessionMetrics(records: VisitRecord[]): SessionMetrics {
  const fields = records.flatMap((record) => record.fields);
  const durations = records
    .map((record) => record.duration_ms)
    .filter((value): value is number => typeof value === "number" && value >= 0);

  const medianMs = median(durations);

  return {
    records: records.length,
    fields: fields.length,
    autoAccepted: fields.filter((field) => field.status === "green" && !field.corrected).length,
    readback: records.reduce((total, record) => total + record.readbacks, 0),
    corrections: records.reduce((total, record) => total + record.corrections, 0),
    medianSeconds: medianMs === null ? null : Math.round((medianMs / 1000) * 10) / 10,
  };
}
