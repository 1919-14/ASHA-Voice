/**
 * Due Soon (WF-C1): the next illustrative ANC/HBNC window for a local patient.
 *
 * The window is a memory aid for supervision, not a clinical protocol and not a
 * diagnosis. `reviewed_by_clinician` is false in the mirrored schedule data.
 * Everything is computed from local patients and local visits; no network is
 * needed, so an offline save appears immediately.
 */

import type { VisitRecord } from "../api/types";
import schedules from "../data/due_schedules.json";
import { addDays, dateOfTimestamp, daysBetween } from "./dates";
import type { Patient, Track } from "./patients";
import { normalizeName, normalizeVillage } from "./tracker";

export type DueBucket = "overdue" | "today" | "soon" | "later" | "not_due";

interface ScheduleVisit {
  id: string;
  label_en: string;
  label_hinglish: string;
  from: number;
  to: number;
}

interface Schedule {
  anchor: string;
  visits: ScheduleVisit[];
}

const SCHEDULES = schedules as unknown as Record<"ANC" | "HBNC", Schedule>;

export interface DueItem {
  patientId: string;
  name: string;
  village: string;
  track: Track;
  windowId: string;
  labelEn: string;
  labelHinglish: string;
  /** Inclusive local date-only window. */
  windowStart: string;
  windowEnd: string;
  daysUntilStart: number;
  daysUntilEnd: number;
  bucket: DueBucket;
  /** 1-based position of this window within the track's schedule. */
  visitNumber: number;
  visitCount: number;
}

export interface DueSoonResult {
  items: DueItem[];
  /** Local patients without an anchor or with no remaining window. */
  unscheduled: Patient[];
  reviewedByClinician: boolean;
}

export interface DueGroups {
  overdue: DueItem[];
  today: DueItem[];
  next7: DueItem[];
  next30: DueItem[];
  notDue: DueItem[];
}

function fieldValue(record: VisitRecord, name: string): unknown {
  return record.fields.find((entry) => entry.name === name)?.value;
}

function textField(record: VisitRecord, name: string): string {
  const value = fieldValue(record, name);
  return typeof value === "string" ? value : "";
}

function samePatient(patient: Patient, record: VisitRecord): boolean {
  if (record.patient_id === patient.id) return true;
  const name = textField(record, "name");
  const village = textField(record, "village");
  return (
    normalizeName(name) === normalizeName(patient.name) &&
    normalizeVillage(village) === normalizeVillage(patient.village)
  );
}

function lastVisitDay(patient: Patient, records: readonly VisitRecord[], anchor: string): number | null {
  let latest = "";
  for (const record of records) {
    if (!samePatient(patient, record)) continue;
    const day = dateOfTimestamp(record.saved_at);
    if (day && (!latest || day > latest)) latest = day;
  }
  if (!latest) return null;
  return daysBetween(anchor, latest);
}

function anchorFor(patient: Patient): { anchor: string; track: "ANC" | "HBNC" } | null {
  if (patient.active_track === "ANC" && patient.lmp_date) {
    return { anchor: patient.lmp_date, track: "ANC" };
  }
  if (patient.active_track === "HBNC" && patient.dob) {
    return { anchor: patient.dob, track: "HBNC" };
  }
  return null;
}

function bucketFor(today: string, start: string, end: string): {
  bucket: DueBucket;
  daysUntilStart: number;
  daysUntilEnd: number;
} | null {
  const daysUntilStart = daysBetween(today, start);
  const daysUntilEnd = daysBetween(today, end);
  if (daysUntilStart === null || daysUntilEnd === null) return null;
  if (daysUntilEnd < 0) return { bucket: "overdue", daysUntilStart, daysUntilEnd };
  if (daysUntilStart <= 0) return { bucket: "today", daysUntilStart, daysUntilEnd };
  if (daysUntilStart <= 7) return { bucket: "soon", daysUntilStart, daysUntilEnd };
  if (daysUntilStart <= 30) return { bucket: "later", daysUntilStart, daysUntilEnd };
  return { bucket: "not_due", daysUntilStart, daysUntilEnd };
}

/**
 * The next window is the first one not yet covered by a stored visit. For ANC a
 * visit on/after a window's start counts that window as done; for HBNC a visit
 * on the exact day counts it as done and the next day-window becomes due.
 */
export function buildDueSoon(
  patients: readonly Patient[],
  records: readonly VisitRecord[],
  today: string,
): DueSoonResult {
  const items: DueItem[] = [];
  const unscheduled: Patient[] = [];

  for (const patient of patients) {
    const anchor = anchorFor(patient);
    if (!anchor) {
      unscheduled.push(patient);
      continue;
    }
    const schedule = SCHEDULES[anchor.track];
    if (!schedule) {
      unscheduled.push(patient);
      continue;
    }
    const lastDay = lastVisitDay(patient, records, anchor.anchor);
    const next = schedule.visits.find((visit) =>
      lastDay === null ? true : lastDay < visit.from,
    );
    if (!next) {
      unscheduled.push(patient);
      continue;
    }
    const start = addDays(anchor.anchor, next.from);
    const end = addDays(anchor.anchor, next.to);
    const bucket = bucketFor(today, start, end);
    if (!bucket) {
      unscheduled.push(patient);
      continue;
    }
    items.push({
      patientId: patient.id,
      name: patient.name,
      village: patient.village,
      track: anchor.track,
      windowId: next.id,
      labelEn: next.label_en,
      labelHinglish: next.label_hinglish,
      windowStart: start,
      windowEnd: end,
      daysUntilStart: bucket.daysUntilStart,
      daysUntilEnd: bucket.daysUntilEnd,
      bucket: bucket.bucket,
      visitNumber: schedule.visits.indexOf(next) + 1,
      visitCount: schedule.visits.length,
    });
  }

  items.sort((a, b) => {
    const order: Record<DueBucket, number> = {
      overdue: 0,
      today: 1,
      soon: 2,
      later: 3,
      not_due: 4,
    };
    const byBucket = order[a.bucket] - order[b.bucket];
    return byBucket !== 0 ? byBucket : a.windowStart.localeCompare(b.windowStart);
  });

  return {
    items,
    unscheduled,
    reviewedByClinician: schedules.reviewed_by_clinician === true,
  };
}

export function groupDueSoon(items: readonly DueItem[]): DueGroups {
  const groups: DueGroups = {
    overdue: [],
    today: [],
    next7: [],
    next30: [],
    notDue: [],
  };
  for (const item of items) {
    if (item.bucket === "overdue") groups.overdue.push(item);
    else if (item.bucket === "today") groups.today.push(item);
    else if (item.bucket === "soon") groups.next7.push(item);
    else if (item.bucket === "later") groups.next30.push(item);
    else groups.notDue.push(item);
  }
  return groups;
}

export function dueLabel(item: DueItem, lang: "en" | "hi" | "hinglish"): string {
  return lang === "en" ? item.labelEn : item.labelHinglish;
}
