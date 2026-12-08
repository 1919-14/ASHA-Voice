/**
 * WF-E1: a device-local, register-style ANM summary.
 *
 * This is deliberately not an RCH/NHM register. It never leaves the phone and
 * never claims an official format. Every missing value stays a dash rather than
 * being inferred. The CSV path is tested for safe quoting and formula injection.
 */

import type { VisitRecord } from "../api/types";
import { dateOfTimestamp } from "./dates";
import { buildDueSoon } from "./dueSoon";
import type { Patient } from "./patients";
import { normalizeName, normalizeVillage } from "./tracker";

export interface AnmPregnantRow {
  kind: "pregnant";
  id: string;
  name: string;
  guardian: string | null;
  villageTola: string;
  edd: string | null;
  lastBp: string | null;
  hb: string | null;
  lastAncDate: string | null;
  ancVisitNo: number | null;
  ancVisits: number;
  highRisk: boolean;
}

export interface AnmNewbornRow {
  kind: "newborn";
  id: string;
  name: string;
  guardian: string | null;
  villageTola: string;
  dob: string | null;
  birthWeightKg: number | null;
  deliveryPlace: string | null;
  hbncDone: number;
  hbncDue: string | null;
}

export interface AnmSummary {
  pregnant: AnmPregnantRow[];
  newborns: AnmNewbornRow[];
}

export const SUMMARY_DISCLAIMER =
  "Register-style summary, not an official RCH/NHM register. Demo only; not medical advice.";

export const CSV_COLUMNS = [
  "group",
  "name",
  "guardian",
  "village_tola",
  "edd",
  "last_bp",
  "hb",
  "last_anc_date",
  "anc_visit_no",
  "high_risk",
  "dob",
  "birth_weight_kg",
  "delivery_place",
  "hbnc_done",
  "hbnc_due",
] as const;

function field(record: VisitRecord, name: string): unknown {
  return record.fields.find((entry) => entry.name === name)?.value;
}

function textField(record: VisitRecord, name: string): string | null {
  const value = field(record, name);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function displayField(record: VisitRecord, name: string): string | null {
  const entry = record.fields.find((item) => item.name === name);
  if (!entry) return null;
  if (typeof entry.display === "string" && entry.display.trim()) return entry.display.trim();
  if (entry.value === null || entry.value === undefined) return null;
  return String(entry.value);
}

function numberField(record: VisitRecord, name: string): number | null {
  const value = field(record, name);
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function patientVillage(patient: Patient): string {
  const tola = patient.tola_address?.trim();
  return tola ? `${patient.village} / ${tola}` : patient.village;
}

function samePatient(patient: Patient, record: VisitRecord): boolean {
  if (record.patient_id === patient.id) return true;
  const name = textField(record, "name");
  const village = textField(record, "village");
  if (!name || !village) return false;
  return (
    normalizeName(name) === normalizeName(patient.name) &&
    normalizeVillage(village) === normalizeVillage(patient.village)
  );
}

function patientRecords(patient: Patient, records: readonly VisitRecord[]): VisitRecord[] {
  return records
    .filter((record) => samePatient(patient, record))
    .sort((a, b) => a.saved_at.localeCompare(b.saved_at));
}

function ancVisits(patient: Patient, records: readonly VisitRecord[]): VisitRecord[] {
  return patientRecords(patient, records).filter(
    (record) =>
      record.visit_kind === "antenatal" ||
      record.visit_kind === "anc" ||
      record.fields.some((entry) =>
        ["pregnancy_months", "pregnancy_weeks", "lmp_date", "anc_visit_no"].includes(
          entry.name,
        ),
      ),
  );
}

function newbornVisits(patient: Patient, records: readonly VisitRecord[]): VisitRecord[] {
  return patientRecords(patient, records).filter(
    (record) =>
      record.visit_kind === "newborn" ||
      record.fields.some((entry) =>
        ["baby_age_days", "hbnc_day", "baby_weight_kg"].includes(entry.name),
      ),
  );
}

/** Build the two register sections from local patients and their visits. */
export function buildAnmSummary(
  patients: readonly Patient[],
  records: readonly VisitRecord[],
  today: string,
): AnmSummary {
  const pregnant: AnmPregnantRow[] = [];
  const newborns: AnmNewbornRow[] = [];

  for (const patient of patients) {
    if (patient.active_track === "ANC") {
      const anc = ancVisits(patient, records);
      const latest = anc[anc.length - 1] ?? patientRecords(patient, records).at(-1);
      const visitNo = latest ? numberField(latest, "anc_visit_no") : null;
      pregnant.push({
        kind: "pregnant",
        id: patient.id,
        name: patient.name,
        guardian: patient.guardian_name ?? null,
        villageTola: patientVillage(patient),
        edd: patient.edd ?? null,
        lastBp: latest ? displayField(latest, "bp") : null,
        hb: latest ? displayField(latest, "hb_level") : null,
        lastAncDate: latest ? dateOfTimestamp(latest.saved_at) || null : null,
        ancVisitNo: visitNo ?? (anc.length > 0 ? anc.length : null),
        ancVisits: anc.length,
        highRisk: patient.high_risk === true || Boolean(latest?.alerts.length),
      });
      continue;
    }

    if (patient.active_track === "HBNC") {
      const hbnc = newbornVisits(patient, records);
      const latest = hbnc.at(-1);
      const due = buildDueSoon([patient], records, today).items[0];
      const weight = patient.birth_weight_kg ?? (latest ? numberField(latest, "baby_weight_kg") : null);
      newborns.push({
        kind: "newborn",
        id: patient.id,
        name: patient.name,
        guardian: patient.guardian_name ?? null,
        villageTola: patientVillage(patient),
        dob: patient.dob ?? null,
        birthWeightKg: weight,
        deliveryPlace:
          patient.delivery_place ?? (latest ? textField(latest, "delivery_place") : null),
        hbncDone: hbnc.length,
        hbncDue: due ? `${due.labelEn} (${due.windowStart} to ${due.windowEnd})` : null,
      });
    }
  }

  const sortRows = <T extends { name: string; villageTola: string }>(rows: T[]) =>
    rows.sort(
      (a, b) =>
        a.name.localeCompare(b.name) || a.villageTola.localeCompare(b.villageTola),
    );
  sortRows(pregnant);
  sortRows(newborns);
  return { pregnant, newborns };
}

export function summaryIsEmpty(summary: AnmSummary): boolean {
  return summary.pregnant.length === 0 && summary.newborns.length === 0;
}

/**
 * Escape one CSV cell. Leading = + - @ are prefixed with an apostrophe so a
 * spreadsheet cannot evaluate a label as a formula.
 */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

function dash(value: unknown): string {
  if (value === null || value === undefined || String(value).trim() === "") return "—";
  return String(value);
}

export function summaryRows(summary: AnmSummary): (string | number | boolean | null)[][] {
  const rows: (string | number | boolean | null)[][] = [];
  for (const row of summary.pregnant) {
    rows.push([
      "pregnant",
      dash(row.name),
      dash(row.guardian),
      dash(row.villageTola),
      dash(row.edd),
      dash(row.lastBp),
      dash(row.hb),
      dash(row.lastAncDate),
      dash(row.ancVisitNo),
      dash(row.highRisk ? "yes" : "no"),
      "—",
      "—",
      "—",
      "—",
      "—",
    ]);
  }
  for (const row of summary.newborns) {
    rows.push([
      "newborn",
      dash(row.name),
      dash(row.guardian),
      dash(row.villageTola),
      "—",
      "—",
      "—",
      "—",
      "—",
      "—",
      dash(row.dob),
      dash(row.birthWeightKg),
      dash(row.deliveryPlace),
      dash(row.hbncDone),
      dash(row.hbncDue),
    ]);
  }
  return rows;
}

/** UTF-8 CSV text with stable columns and an explicit disclaimer row. */
export function summaryCsv(summary: AnmSummary): string {
  const lines: string[] = [CSV_COLUMNS.map(csvCell).join(",")];
  for (const row of summaryRows(summary)) {
    lines.push(row.map(csvCell).join(","));
  }
  lines.push("");
  lines.push([csvCell("Disclaimer"), csvCell(SUMMARY_DISCLAIMER)].join(","));
  return `${lines.join("\r\n")}\r\n`;
}

export function downloadSummaryCsv(summary: AnmSummary, today: string): void {
  const blob = new Blob([`\uFEFF${summaryCsv(summary)}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `asha-register-style-summary-${today}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}
