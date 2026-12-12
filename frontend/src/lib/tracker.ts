/**
 * The survey tracker's rules, as pure functions.
 *
 * A survey is one stored visit. A patient's deadline is the `next_visit` date
 * captured during a visit. The key rule: the newest visit for a patient owns the
 * deadline. If that visit set a new date it becomes the plan; if it did not, any
 * older plan is cleared. A completed visit therefore never leaves a phantom
 * "visit due" for a patient the worker has already seen again.
 *
 * Identity is deliberately conservative: the full normalised name plus the
 * normalised village. A missing name or village is never merged with anyone.
 * That keeps "Sunita, Rampur" and "Sunita, Sitapur" apart, and keeps
 * "Sunita Sharma" apart from "Sunita Verma" even in the same village.
 */

import type { VisitRecord } from "../api/types";
import { dateOfTimestamp, daysBetween, parseIsoDate } from "./dates";

export type DeadlineBucket = "overdue" | "today" | "soon" | "later";

/** A deadline this close counts as "approaching". */
export const SOON_DAYS = 7;

export interface Deadline {
  key: string;
  name: string;
  /** Empty when the visit never recorded one; the row then shows the name alone. */
  village: string;
  /** The active next-visit date, YYYY-MM-DD. */
  due: string;
  /** The most recent completed visit for this patient. */
  lastVisit: string;
  /** Negative when the deadline has passed. */
  daysUntil: number;
  bucket: DeadlineBucket;
}

export interface DateRange {
  from: string;
  to: string;
}

/** Address words that do not change who the patient is. */
const HONORIFICS = new Set([
  "ji",
  "jee",
  "shri",
  "sri",
  "smt",
  "mr",
  "mrs",
  "ms",
  "dr",
  "जी",
  "श्री",
  "श्रीमती",
]);

/** Words that say "this is a village" rather than which village it is. */
const VILLAGE_NOISE = new Set(["gaon", "gram", "village", "गाँव", "गांव"]);

function normalizedWords(value: string, drop: ReadonlySet<string>): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length > 0 && !drop.has(token))
    .join(" ");
}

/** The name as it is matched across visits. */
export function normalizeName(value: string): string {
  return normalizedWords(value, HONORIFICS);
}

/** The village as it is matched across visits. */
export function normalizeVillage(value: string): string {
  return normalizedWords(value, VILLAGE_NOISE);
}

function fieldText(record: VisitRecord, name: string): string | null {
  const value = record.fields.find((field) => field.name === name)?.value;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** The raw name and village, for display only. */
export function patientLabel(
  record: VisitRecord,
): { name: string; village: string } | null {
  const name = fieldText(record, "name");
  const village = fieldText(record, "village");
  return name && village ? { name, village } : null;
}

/**
 * The cross-visit identity, or null when it cannot be known safely.
 * Both a name and a village are required: one shared first name is not a person.
 */
export function patientKey(record: VisitRecord): string | null {
  const label = patientLabel(record);
  if (!label) return null;
  const name = normalizeName(label.name);
  const village = normalizeVillage(label.village);
  return name && village ? `${name}|${village}` : null;
}

/** The active next-visit date on this record, if it is a real date. */
export function nextVisitDate(record: VisitRecord): string | null {
  const raw = fieldText(record, "next_visit");
  return raw && parseIsoDate(raw) ? raw : null;
}

/** The local calendar day the visit was saved. */
export function surveyDate(record: VisitRecord): string {
  return dateOfTimestamp(record.saved_at);
}

function compareRecords(a: VisitRecord, b: VisitRecord): number {
  const aTime = Date.parse(a.saved_at);
  const bTime = Date.parse(b.saved_at);
  if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) {
    return aTime - bTime;
  }
  if (a.saved_at !== b.saved_at) return a.saved_at < b.saved_at ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function bucketFor(daysUntil: number): DeadlineBucket {
  if (daysUntil < 0) return "overdue";
  if (daysUntil === 0) return "today";
  return daysUntil <= SOON_DAYS ? "soon" : "later";
}

/**
 * One deadline per identifiable patient.
 *
 * Visits are replayed oldest first and each one replaces the active date with its
 * own `next_visit`, or with nothing when it has none. The result is that only the
 * newest visit can hold a deadline. An earlier visit cannot resurrect a plan the
 * worker has since moved past, and an early repeat visit clears the old date
 * instead of showing a reminder for someone she has just seen.
 */
export function activeDeadlines(
  records: readonly VisitRecord[],
  today: string,
): Deadline[] {
  const groups = new Map<string, VisitRecord[]>();
  for (const record of records) {
    // A visit with a name but no village still carries a real appointment. It
    // cannot be merged with anyone, so it is its own group rather than dropped:
    // losing a booked date is worse than showing an unlabelled row.
    const key =
      patientKey(record) ?? (fieldText(record, "name") ? `record:${record.id}` : null);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }

  const deadlines: Deadline[] = [];
  for (const [key, group] of groups) {
    group.sort(compareRecords);

    let active: string | null = null;
    for (const record of group) {
      active = nextVisitDate(record);
    }

    if (!active) continue;
    const latest = group[group.length - 1];
    if (!latest) continue;
    const name = fieldText(latest, "name");
    if (!name) continue;
    const daysUntil = daysBetween(today, active);
    if (daysUntil === null) continue;
    deadlines.push({
      key,
      name,
      village: fieldText(latest, "village") ?? "",
      due: active,
      lastVisit: surveyDate(latest),
      daysUntil,
      bucket: bucketFor(daysUntil),
    });
  }

  deadlines.sort(
    (a, b) =>
      a.due.localeCompare(b.due) ||
      a.name.localeCompare(b.name) ||
      a.village.localeCompare(b.village),
  );
  return deadlines;
}

/** True when the range is two real dates in order. */
export function validRange(range: DateRange): boolean {
  const from = parseIsoDate(range.from);
  const to = parseIsoDate(range.to);
  return Boolean(from && to && from.getTime() <= to.getTime());
}

/** Surveys whose local save date is inside the inclusive range. */
export function surveysInRange(
  records: readonly VisitRecord[],
  range: DateRange,
): number {
  if (!validRange(range)) return 0;
  return records.filter((record) => {
    const day = surveyDate(record);
    return day >= range.from && day <= range.to;
  }).length;
}

/** Surveys in the range that cannot be attributed to a patient. */
export function untrackedInRange(
  records: readonly VisitRecord[],
  range: DateRange,
): number {
  if (!validRange(range)) return 0;
  return records.filter((record) => {
    const day = surveyDate(record);
    return day >= range.from && day <= range.to && patientKey(record) === null;
  }).length;
}

/** First and last survey dates on this device, for the "all" preset. */
export function surveyBounds(records: readonly VisitRecord[]): DateRange | null {
  const days = records.map(surveyDate).filter((day) => parseIsoDate(day));
  if (days.length === 0) return null;
  days.sort();
  const from = days[0];
  const to = days[days.length - 1];
  if (!from || !to) return null;
  return { from, to };
}
