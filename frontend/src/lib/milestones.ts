/**
 * WF-E2: workflow milestones, never an earnings estimate.
 *
 * Counts come from visits already stored on this device. Money is rendered only
 * when the data file has both a non-null amount and a non-empty official source;
 * otherwise no amount is shown at all. The targets are illustrative workflow
 * targets and must not be read as an entitlement.
 */

import type { Lang, VisitRecord } from "../api/types";
import { dateOfTimestamp } from "./dates";

export interface IncentiveMilestone {
  id: string;
  label_en: string;
  label_hinglish: string;
  target: number | null;
  target_csection: number | null;
  amount_inr: number | null;
  source: string;
}

export interface IncentiveData {
  reviewed_by_clinician?: boolean;
  milestones: IncentiveMilestone[];
}

export interface MilestoneProgress {
  id: string;
  label: string;
  completed: number;
  target: number | null;
  due: number | null;
  amountInr: number | null;
  source: string;
}

export function monthRange(today: string): { from: string; to: string } {
  const month = today.slice(0, 7);
  const first = `${month}-01`;
  const lastDay = new Date(
    Number(today.slice(0, 4)),
    Number(today.slice(5, 7)),
    0,
  ).getDate();
  return { from: first, to: `${month}-${String(lastDay).padStart(2, "0")}` };
}

export function inMonth(record: VisitRecord, today: string): boolean {
  const day = dateOfTimestamp(record.saved_at);
  const range = monthRange(today);
  return Boolean(day) && day >= range.from && day <= range.to;
}

function field(record: VisitRecord, name: string): unknown {
  return record.fields.find((entry) => entry.name === name)?.value;
}

function text(record: VisitRecord, name: string): string {
  const value = field(record, name);
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isAnc(record: VisitRecord): boolean {
  return (
    record.visit_kind === "antenatal" ||
    record.visit_kind === "anc" ||
    ["pregnancy_months", "pregnancy_weeks", "lmp_date", "anc_visit_no"].some(
      (name) => field(record, name) !== undefined,
    )
  );
}

function isHbnc(record: VisitRecord): boolean {
  return (
    record.visit_kind === "newborn" ||
    ["baby_age_days", "hbnc_day", "baby_weight_kg"].some(
      (name) => field(record, name) !== undefined,
    )
  );
}

function institutionalDelivery(record: VisitRecord): boolean {
  return /hospital|phc|chc|clinic|institutional|aspatal|अस्पताल/.test(
    text(record, "delivery_place"),
  );
}

function caesarean(record: VisitRecord): boolean {
  return /c[-\s]?section|cesarean|caesarean|operation/.test(
    text(record, "delivery_place"),
  );
}

function immunisation(record: VisitRecord): boolean {
  if (record.visit_kind.toLowerCase().includes("immun")) return true;
  const vaccines = field(record, "vaccines_given");
  return Array.isArray(vaccines) && vaccines.length > 0;
}

function amountFor(milestone: IncentiveMilestone): number | null {
  if (
    typeof milestone.amount_inr !== "number" ||
    !Number.isFinite(milestone.amount_inr) ||
    milestone.amount_inr < 0 ||
    !milestone.source.trim()
  ) {
    return null;
  }
  return milestone.amount_inr;
}

function targetFor(milestone: IncentiveMilestone, records: readonly VisitRecord[]): number | null {
  if (
    milestone.id === "hbnc_visits" &&
    records.some((record) => isHbnc(record) && caesarean(record))
  ) {
    return milestone.target_csection ?? milestone.target;
  }
  return milestone.target;
}

/** Count the month's workflow milestones from local visits. */
export function milestoneProgress(
  records: readonly VisitRecord[],
  today: string,
  data: IncentiveData,
  lang: Lang,
): MilestoneProgress[] {
  const month = records.filter((record) => inMonth(record, today));
  return data.milestones.map((milestone) => {
    let completed = 0;
    if (milestone.id === "anc_visits") completed = month.filter(isAnc).length;
    else if (milestone.id === "institutional_delivery") {
      completed = month.filter(institutionalDelivery).length;
    } else if (milestone.id === "hbnc_visits") completed = month.filter(isHbnc).length;
    else if (milestone.id === "immunisation_entries") {
      completed = month.filter(immunisation).length;
    }

    const target = targetFor(milestone, month);
    return {
      id: milestone.id,
      label: lang === "en" ? milestone.label_en : milestone.label_hinglish,
      completed,
      target,
      due: target === null ? null : Math.max(target - completed, 0),
      amountInr: amountFor(milestone),
      source: milestone.source.trim(),
    };
  });
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}
