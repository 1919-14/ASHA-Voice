/**
 * One short, truthful line about the previous visit (WF-B2).
 *
 * This is not a dashboard and not a diagnosis. It shows only values that were
 * actually stored. Missing vitals or anchors are omitted. Trend notices remain a
 * separate, quieter signal and are never turned into danger alerts here.
 */

import type { Lang, VisitRecord } from "../api/types";
import { daysBetween, dateOfTimestamp } from "./dates";
import type { Patient } from "./patients";
import { normalizeName, normalizeVillage } from "./tracker";

export interface PriorVisitLine {
  /** Display line, and the exact text a worker may choose to hear. */
  text: string;
  /** English/Hindi variants are selected by `text`; this is for tests/labels. */
  lang: Lang;
  /** Empty when there is no usable prior visit. */
  hasContent: boolean;
}

function field(record: VisitRecord, name: string): unknown {
  return record.fields.find((entry) => entry.name === name)?.value;
}

function textField(record: VisitRecord, name: string): string | null {
  const value = field(record, name);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function shortDate(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function bp(value: unknown): string | null {
  if (value && typeof value === "object" && "sys" in value && "dia" in value) {
    return `${String(value.sys)}/${String(value.dia)}`;
  }
  return null;
}

function latestFor(
  records: readonly VisitRecord[],
  name: string,
  village: string,
  excludeId?: string,
): VisitRecord | null {
  const wantedName = normalizeName(name);
  const wantedVillage = normalizeVillage(village);
  if (!wantedName || !wantedVillage) return null;
  const rows = records
    .filter((record) => record.id !== excludeId)
    .filter((record) => {
      const recordName = textField(record, "name");
      const recordVillage = textField(record, "village");
      return (
        recordName !== null &&
        recordVillage !== null &&
        normalizeName(recordName) === wantedName &&
        normalizeVillage(recordVillage) === wantedVillage
      );
    })
    .sort((a, b) => b.saved_at.localeCompare(a.saved_at));
  return rows[0] ?? null;
}

function joinParts(parts: string[]): string {
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0]!;
  return `${parts.slice(0, -1).join(", ")} aur ${parts.at(-1)}`;
}

function englishParts(record: VisitRecord): string[] {
  const parts: string[] = [];
  const pressure = bp(field(record, "bp"));
  if (pressure) parts.push(`BP ${pressure}`);
  const weight = field(record, "weight_kg");
  if (typeof weight === "number") parts.push(`weight ${weight} kg`);
  return parts;
}

function hinglishParts(record: VisitRecord): string[] {
  const parts: string[] = [];
  const pressure = bp(field(record, "bp"));
  if (pressure) parts.push(`BP ${pressure}`);
  const weight = field(record, "weight_kg");
  if (typeof weight === "number") parts.push(`vajan ${weight} kg`);
  return parts;
}

function hindiParts(record: VisitRecord): string[] {
  const parts: string[] = [];
  const pressure = bp(field(record, "bp"));
  if (pressure) parts.push(`BP ${pressure}`);
  const weight = field(record, "weight_kg");
  if (typeof weight === "number") parts.push(`वज़न ${weight} किलो`);
  return parts;
}

function anchorText(
  record: VisitRecord,
  patient: Patient | null | undefined,
  lang: Lang,
  today: string,
): string[] {
  const result: string[] = [];
  const edd = field(record, "edd") ?? patient?.edd;
  const dob = field(record, "dob") ?? patient?.dob;
  if (typeof edd === "string") {
    const days = daysBetween(today, edd);
    if (days !== null) {
      if (days > 0) {
        result.push(
          lang === "en"
            ? `${days} days until delivery.`
            : lang === "hi"
              ? `डिलीवरी में ${days} दिन बाकी हैं।`
              : `Delivery mein ${days} din bache hain.`,
        );
      } else if (days === 0) {
        result.push(
          lang === "en"
            ? "Delivery date is today."
            : lang === "hi"
              ? "डिलीवरी की तारीख आज है।"
              : "Delivery ki date aaj hai.",
        );
      } else {
        result.push(
          lang === "en"
            ? `Delivery date passed ${Math.abs(days)} days ago.`
            : lang === "hi"
              ? `डिलीवरी की तारीख ${Math.abs(days)} दिन पहले निकल गई।`
              : `Delivery ki date ${Math.abs(days)} din pehle nikal gayi.`,
        );
      }
    }
  }
  if (typeof dob === "string") {
    const age = daysBetween(dob, today);
    if (age !== null && age >= 0) {
      result.push(
        lang === "en"
          ? `The baby is ${age} days old.`
          : lang === "hi"
            ? `बच्चा ${age} दिन का है।`
            : `Bachcha ${age} din ka hai.`,
      );
    }
  }
  return result;
}

/**
 * Build the line for a returning patient. `records` is the device store; the
 * current visit is excluded by id when the caller has one. A first visit or an
 * unusable identity returns `hasContent: false` and empty text.
 */
export function buildPriorVisitLine(
  records: readonly VisitRecord[],
  name: string | null | undefined,
  village: string | null | undefined,
  lang: Lang,
  today: string,
  excludeId?: string,
  patient?: Patient | null,
): PriorVisitLine {
  if (!name || !village) return { text: "", lang, hasContent: false };
  const prior = latestFor(records, name, village, excludeId);
  if (!prior) return { text: "", lang, hasContent: false };

  const date = shortDate(prior.saved_at);
  const values =
    lang === "en"
      ? englishParts(prior)
      : lang === "hi"
        ? hindiParts(prior)
        : hinglishParts(prior);
  const valuesText = joinParts(values);
  const anchors = anchorText(prior, patient, lang, today);

  const prefix =
    lang === "en" ? `Last visit (${date})` : lang === "hi" ? `पिछली विज़िट (${date})` : `Pichli visit (${date})`;
  let sentence = prefix;
  if (valuesText) sentence += `: ${valuesText}`;
  sentence += ".";
  if (anchors.length > 0) sentence += ` ${anchors.join(" ")}`;
  return { text: sentence, lang, hasContent: true };
}

/** The local calendar day of a record, exported for test fixtures. */
export function visitDay(record: VisitRecord): string {
  return dateOfTimestamp(record.saved_at);
}
