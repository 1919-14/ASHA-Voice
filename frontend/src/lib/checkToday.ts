/**
 * "What to check today" (WF-C2): one deterministic, local-only card on Home.
 *
 * It is a triage prompt for the worker's memory, not a diagnosis. The order is
 * fixed (overdue, today, danger follow-up, low-confidence follow-up) and the card
 * never invents a patient. No network call is made here.
 */

import type { Lang, VisitRecord } from "../api/types";
import { dateOfTimestamp, daysBetween } from "./dates";
import { buildDueSoon, type DueItem } from "./dueSoon";
import type { Patient } from "./patients";

export type CheckKind = "due" | "danger-followup" | "confidence-followup";

export interface CheckTodayItem {
  id: string;
  kind: CheckKind;
  patientId: string | null;
  /** For a follow-up, the stored visit to open; due checks start a new visit. */
  recordId?: string | null;
  text: string;
  action: string;
}

interface CheckCandidate {
  id: string;
  kind: CheckKind;
  patientId: string | null;
  recordId?: string | null;
  order: number;
  textEn: string;
  textHinglish: string;
  textHi: string;
  actionEn: string;
  actionHinglish: string;
  actionHi: string;
}

function fieldText(record: VisitRecord, name: string): string {
  const value = record.fields.find((entry) => entry.name === name)?.value;
  return typeof value === "string" ? value.trim() : "";
}

function patientName(record: VisitRecord): string {
  return fieldText(record, "name") || "patient";
}

function recentDanger(records: readonly VisitRecord[], today: string): VisitRecord | null {
  const rows = records
    .filter((record) => record.alerts.length > 0)
    .filter((record) => {
      const day = dateOfTimestamp(record.saved_at);
      const age = day ? daysBetween(day, today) : null;
      return age !== null && age >= 0 && age <= 7;
    })
    .sort((a, b) => b.saved_at.localeCompare(a.saved_at));
  return rows[0] ?? null;
}

function recentUnresolved(records: readonly VisitRecord[], today: string): VisitRecord | null {
  const rows = records
    .filter((record) => record.fields.some((field) => field.status !== "green"))
    .filter((record) => {
      const day = dateOfTimestamp(record.saved_at);
      const age = day ? daysBetween(day, today) : null;
      return age !== null && age >= 0 && age <= 14;
    })
    .sort((a, b) => b.saved_at.localeCompare(a.saved_at));
  return rows[0] ?? null;
}

function dueTexts(item: DueItem): {
  en: string;
  hinglish: string;
  hi: string;
} {
  const where = `${item.name}, ${item.village}`;
  if (item.bucket === "overdue") {
    return {
      en: `${where}: the ${item.labelEn} window has passed. Check her today.`,
      hinglish: `${where}: ${item.labelHinglish} ki window nikal gayi. Aaj check karein.`,
      hi: `${where}: ${item.labelHinglish} की विंडो निकल गई। आज जाँच करें।`,
    };
  }
  if (item.bucket === "today") {
    return {
      en: `${where}: ${item.labelEn} is due today.`,
      hinglish: `${where}: ${item.labelHinglish} aaj due hai.`,
      hi: `${where}: ${item.labelHinglish} आज देय है।`,
    };
  }
  return {
    en: `${where}: ${item.labelEn} is coming up in the next 7 days.`,
    hinglish: `${where}: ${item.labelHinglish} agle 7 din mein hai.`,
    hi: `${where}: ${item.labelHinglish} अगले 7 दिनों में है।`,
  };
}

function action(lang: Lang, en: string, hinglish: string, hi: string): string {
  return lang === "en" ? en : lang === "hi" ? hi : hinglish;
}

function pickText(candidate: CheckCandidate, lang: Lang): string {
  return lang === "en" ? candidate.textEn : lang === "hi" ? candidate.textHi : candidate.textHinglish;
}

/** At most two checks, in a fixed order. Empty means the card must be hidden. */
export function buildCheckToday(
  patients: readonly Patient[],
  records: readonly VisitRecord[],
  today: string,
  lang: Lang,
): CheckTodayItem[] {
  const due = buildDueSoon(patients, records, today).items.filter(
    (item) => item.bucket === "overdue" || item.bucket === "today" || item.bucket === "soon",
  );
  const candidates: CheckCandidate[] = [];

  const firstDue = due[0];
  if (firstDue) {
    const texts = dueTexts(firstDue);
    candidates.push({
      id: `due-${firstDue.patientId}-${firstDue.windowId}`,
      kind: "due",
      patientId: firstDue.patientId,
      order: firstDue.bucket === "overdue" ? 0 : firstDue.bucket === "today" ? 1 : 2,
      textEn: texts.en,
      textHinglish: texts.hinglish,
      textHi: texts.hi,
      actionEn: "Start visit",
      actionHinglish: "Visit shuru karein",
      actionHi: "विज़िट शुरू करें",
    });
  }

  const danger = recentDanger(records, today);
  if (danger) {
    const name = patientName(danger);
    candidates.push({
      id: `danger-${danger.id}`,
      kind: "danger-followup",
      patientId: danger.patient_id ?? null,
      recordId: danger.id,
      order: 3,
      textEn: `${name}: a danger sign was recorded in the last week. Check again today.`,
      textHinglish: `${name}: pichhli visit mein danger sign tha. Aaj dobara check karein.`,
      textHi: `${name}: पिछली विज़िट में खतरे का संकेत था। आज दोबारा जाँच करें।`,
      actionEn: "Open visit",
      actionHinglish: "Visit kholein",
      actionHi: "विज़िट खोलें",
    });
  }

  const unresolved = recentUnresolved(records, today);
  if (unresolved) {
    const name = patientName(unresolved);
    candidates.push({
      id: `confidence-${unresolved.id}`,
      kind: "confidence-followup",
      patientId: unresolved.patient_id ?? null,
      recordId: unresolved.id,
      order: 4,
      textEn: `${name}: an unclear field from the last visit is still unresolved. Check it today.`,
      textHinglish: `${name}: pichhli visit ka ek field clear nahi tha. Aaj check karein.`,
      textHi: `${name}: पिछली विज़िट का एक फ़ील्ड स्पष्ट नहीं था। आज जाँच करें।`,
      actionEn: "Check field",
      actionHinglish: "Field check karein",
      actionHi: "फ़ील्ड जाँचें",
    });
  }

  return candidates
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .slice(0, 2)
    .map((candidate) => ({
      id: candidate.id,
      kind: candidate.kind,
      patientId: candidate.patientId,
      recordId: candidate.recordId ?? null,
      text: pickText(candidate, lang),
      action: action(
        lang,
        candidate.actionEn,
        candidate.actionHinglish,
        candidate.actionHi,
      ),
    }));
}
