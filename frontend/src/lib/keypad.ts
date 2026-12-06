/**
 * Keypad entry, parsed into the field's own value shape.
 *
 * Pure on purpose: the keypad is the last resort for a value the voice path could
 * not settle, so its rules are tested rather than trusted.
 */

import { parseTemperature } from "./temperature";

export const NUMERIC_FIELDS = [
  "pregnancy_months",
  "pregnancy_weeks",
  "weight_kg",
  "baby_age_days",
  "temp_c",
  "heart_rate",
  "spo2",
  "respiratory_rate",
];

export const KEYPAD_MAX_LENGTH = 7;

/** Which keys a field needs. Numbers only, except BP which takes one slash. */
export function keypadKeys(field: string): string[] {
  if (field === "bp") {
    return ["1", "2", "3", "4", "5", "6", "7", "8", "9", "/", "0", "del"];
  }
  if (field === "next_visit") {
    return ["1", "2", "3", "4", "5", "6", "7", "8", "9", "-", "0", "del"];
  }
  if (field === "weight_kg") {
    return ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];
  }
  return ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "del", "clear"];
}

/** Apply one key press to the raw buffer. */
export function pressKey(raw: string, key: string, field: string): string {
  if (key === "del") return raw.slice(0, -1);
  if (key === "clear") return "";
  if (!keypadKeys(field).includes(key)) return raw;

  if (key === "/" && (raw.includes("/") || raw.length === 0)) return raw;
  if (key === "." && (raw.includes(".") || raw.length === 0)) return raw;
  if (key === "-" && raw.includes("-")) return raw;
  if (raw.length >= KEYPAD_MAX_LENGTH) return raw;

  return raw + key;
}

export interface KeypadEntry {
  value: unknown;
  display: string;
}

/**
 * Turn the buffer into a value for the field, or null when it is not usable.
 *
 * A wrong shape here would write a nonsense value into the record, so every
 * branch is strict: no coercion of partial input, and no silent zero.
 */
export function parseEntry(field: string, raw: string): KeypadEntry | null {
  const text = raw.trim();
  if (!text) return null;

  if (field === "bp") {
    const match = /^(\d{2,3})\/(\d{2,3})$/.exec(text);
    if (!match) return null;
    const sys = Number(match[1]);
    const dia = Number(match[2]);
    if (sys <= 0 || dia <= 0) return null;
    return { value: { sys, dia }, display: `${sys}/${dia}` };
  }

  if (field === "next_visit") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
    return { value: text, display: text };
  }

  if (field === "temp_c") {
    return parseTemperature(text);
  }

  if (field === "weight_kg") {
    const number = Number(text);
    if (!Number.isFinite(number) || number <= 0) return null;
    return { value: number, display: String(number) };
  }

  if (NUMERIC_FIELDS.includes(field)) {
    const number = Number(text);
    if (!Number.isFinite(number) || number <= 0) return null;
    const rounded = Math.round(number);
    return { value: rounded, display: String(rounded) };
  }

  return { value: text, display: text };
}
