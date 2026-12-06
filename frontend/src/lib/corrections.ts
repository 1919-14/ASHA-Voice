/**
 * One value from one line of typed or spoken text.
 *
 * The read-back asks a question; the answer is free text. Parsing lives here so the
 * review editor, the confirmation screen and the records editor all accept the same
 * shapes: "120/80", "120 by 80", "55.5", "sar dard, bukhar".
 */

import { parseTemperature } from "./temperature";

export interface Correction {
  value: unknown;
  display: string;
}

const NUMERIC = new Set([
  "pregnancy_months",
  "pregnancy_weeks",
  "baby_age_days",
  "weight_kg",
  "temp_c",
  "heart_rate",
  "spo2",
  "respiratory_rate",
]);

export function parseCorrection(field: string, text: string): Correction | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (field === "bp") {
    const match = trimmed.match(/(\d{2,3})\D+(\d{2,3})/);
    if (!match) return null;
    const sys = Number(match[1]);
    const dia = Number(match[2]);
    if (!Number.isFinite(sys) || !Number.isFinite(dia)) return null;
    return { value: { sys, dia }, display: `${sys}/${dia}` };
  }

  if (field === "symptoms") {
    const codes = trimmed
      .split(",")
      .map((part) => part.trim().toLowerCase().replace(/\s+/g, "_"))
      .filter(Boolean);
    if (codes.length === 0) return null;
    return { value: codes, display: codes.join(", ") };
  }

  if (field === "temp_c") {
    return parseTemperature(trimmed);
  }

  if (NUMERIC.has(field)) {
    const number = Number(trimmed.replace(/[^\d.]/g, ""));
    if (!Number.isFinite(number)) return null;
    return { value: number, display: String(number) };
  }

  if (field === "next_visit") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
    return { value: trimmed, display: trimmed };
  }

  return { value: trimmed, display: trimmed };
}
