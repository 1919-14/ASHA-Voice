import { useMemo } from "react";

import { isoToday, type Lang, type VisitRecord } from "../api/types";
import {
  SUMMARY_DISCLAIMER,
  buildAnmSummary,
  downloadSummaryCsv,
  type AnmNewbornRow,
  type AnmPregnantRow,
} from "../lib/anmSummary";
import type { Patient } from "../lib/patients";

export interface SummaryProps {
  records: VisitRecord[];
  patients: Patient[];
  lang?: Lang;
  onBack: () => void;
}

function dash(value: string | number | null | undefined): string {
  if (value === null || value === undefined || String(value).trim() === "") return "—";
  return String(value);
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const parts = value.split("-").map(Number);
  const [year, month, day] = parts;
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function PregnantTable({ rows }: { rows: AnmPregnantRow[] }) {
  return (
    <div className="summary__table-wrap">
      <table className="summary__table">
        <caption>Pregnant women</caption>
        <thead>
          <tr>
            <th>Name</th>
            <th>Guardian</th>
            <th>Village / tola</th>
            <th>EDD</th>
            <th>Last BP</th>
            <th>Hb</th>
            <th>Last ANC</th>
            <th>ANC no.</th>
            <th>High risk</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={9} className="summary__empty">
                No pregnant women in device records.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.name}</th>
                <td>{dash(row.guardian)}</td>
                <td>{row.villageTola}</td>
                <td>{formatDate(row.edd)}</td>
                <td>{dash(row.lastBp)}</td>
                <td>{dash(row.hb)}</td>
                <td>{formatDate(row.lastAncDate)}</td>
                <td>{dash(row.ancVisitNo)}</td>
                <td>{row.highRisk ? "Yes" : "No"}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function NewbornTable({ rows }: { rows: AnmNewbornRow[] }) {
  return (
    <div className="summary__table-wrap">
      <table className="summary__table">
        <caption>Newborns</caption>
        <thead>
          <tr>
            <th>Name</th>
            <th>Guardian</th>
            <th>Village / tola</th>
            <th>DOB</th>
            <th>Birth weight</th>
            <th>Delivery place</th>
            <th>HBNC done</th>
            <th>HBNC due</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={8} className="summary__empty">
                No newborns in device records.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.name}</th>
                <td>{dash(row.guardian)}</td>
                <td>{row.villageTola}</td>
                <td>{formatDate(row.dob)}</td>
                <td>{row.birthWeightKg === null ? "—" : `${row.birthWeightKg} kg`}</td>
                <td>{dash(row.deliveryPlace)}</td>
                <td>{row.hbncDone}</td>
                <td>{dash(row.hbncDue)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function Summary({ records, patients, lang = "hinglish", onBack }: SummaryProps) {
  const today = useMemo(() => isoToday(), []);
  const summary = useMemo(() => buildAnmSummary(patients, records, today), [patients, records, today]);
  const hint =
    lang === "en"
      ? "Built only from this phone's patients and visits. Print it or download a CSV. This is not an official RCH/NHM register."
      : lang === "hi"
        ? "सिर्फ इस फ़ोन के मरीज़ों और विज़िट से बना। प्रिंट करें या CSV डाउनलोड करें। यह आधिकारिक RCH/NHM रजिस्टर नहीं है।"
        : "Sirf is phone ke patients aur visits se bana. Print karein ya CSV download karein. Ye official RCH/NHM register nahi hai.";

  return (
    <div className="screen screen--summary">
      <header className="screen__head">
        <p className="screen__kicker">ANM · device-local</p>
        <h1 className="screen__title">Register-style summary</h1>
        <p className="screen__hint">{hint}</p>
      </header>

      <div className="screen__actions summary__toolbar">
        <button type="button" className="pill pill--outline" onClick={onBack}>
          Back to Tracker
        </button>
        <button type="button" className="pill pill--solid" onClick={() => window.print()}>
          Print summary
        </button>
        <button
          type="button"
          className="pill pill--outline"
          onClick={() => downloadSummaryCsv(summary, today)}
        >
          Download CSV
        </button>
      </div>

      <article className="summary__paper">
        <header className="summary__head">
          <div>
            <h2 className="summary__title">Register-style summary</h2>
            <p className="summary__meta">
              Device-local · Generated {formatDate(today)} · {records.length} visits ·{" "}
              {patients.length} patients
            </p>
          </div>
          <p className="summary__badge">Demo · not official</p>
        </header>

        <PregnantTable rows={summary.pregnant} />
        <NewbornTable rows={summary.newborns} />

        <footer className="summary__foot">
          <p>{SUMMARY_DISCLAIMER}</p>
          <p>
            Missing values are shown as —. The grouping comes only from patients and
            visits stored on this phone; no server data is added.
          </p>
        </footer>
      </article>
    </div>
  );
}
