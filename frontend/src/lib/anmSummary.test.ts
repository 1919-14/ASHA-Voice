import { describe, expect, it } from "vitest";

import type { RecordField, VisitRecord } from "../api/types";
import type { Patient } from "./patients";
import {
  CSV_COLUMNS,
  SUMMARY_DISCLAIMER,
  buildAnmSummary,
  csvCell,
  summaryCsv,
} from "./anmSummary";

function field(name: string, value: unknown, display = String(value)): RecordField {
  return { name, value, display, status: "green", corrected: false };
}

function visit(
  id: string,
  patientId: string,
  fields: RecordField[],
  kind = "general",
): VisitRecord {
  return {
    id,
    patient_id: patientId,
    saved_at: "2026-12-08T10:00:00+00:00",
    visit_kind: kind,
    transcript: "",
    lang: "hinglish",
    noise_level: "low",
    asr_confidence: 0.9,
    fields,
    corrections: 0,
    readbacks: 0,
    alerts: [],
    duration_ms: 1000,
    pending: false,
    sync_error: null,
  };
}

function patient(overrides: Partial<Patient>): Patient {
  const now = "2026-12-01T10:00:00+00:00";
  return {
    id: "patient-1",
    worker_id: "worker-1",
    name: "Sunita",
    phonetic_key: "sunita",
    village: "Rampur",
    active_track: "ANC",
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

describe("ANM summary", () => {
  it("groups pregnant women and newborns from local patients and visits", () => {
    const pregnant = patient({
      id: "anc-1",
      name: "Sunita",
      guardian_name: "Ramesh",
      edd: "2026-12-19",
      high_risk: true,
    });
    const newborn = patient({
      id: "hbnc-1",
      name: "Meena",
      active_track: "HBNC",
      dob: "2026-12-01",
      birth_weight_kg: 2.1,
      delivery_place: "PHC",
      phonetic_key: "meena",
    });
    const records = [
      visit(
        "visit-anc",
        "anc-1",
        [
          field("name", "Sunita"),
          field("village", "Rampur"),
          field("bp", { sys: 150, dia: 100 }, "150/100"),
          field("hb_level", 9.4, "9.4 g/dL"),
          field("anc_visit_no", 3, "3"),
        ],
        "antenatal",
      ),
      visit(
        "visit-hbnc",
        "hbnc-1",
        [
          field("name", "Meena"),
          field("village", "Rampur"),
          field("baby_weight_kg", 2.1, "2.1 kg"),
        ],
        "newborn",
      ),
    ];

    const summary = buildAnmSummary([pregnant, newborn], records, "2026-12-08");

    expect(summary.pregnant).toHaveLength(1);
    expect(summary.pregnant[0]).toMatchObject({
      name: "Sunita",
      guardian: "Ramesh",
      villageTola: "Rampur",
      lastBp: "150/100",
      hb: "9.4 g/dL",
      ancVisitNo: 3,
      highRisk: true,
    });
    expect(summary.newborns[0]).toMatchObject({
      name: "Meena",
      birthWeightKg: 2.1,
      deliveryPlace: "PHC",
      hbncDone: 1,
    });
    expect(summary.newborns[0]?.hbncDue).toContain("HBNC day 1");
  });

  it("leaves missing fields as dashes and sorts rows", () => {
    const summary = buildAnmSummary(
      [
        patient({ id: "b", name: "Zoya", phonetic_key: "zoya" }),
        patient({ id: "a", name: "Asha", phonetic_key: "asha" }),
      ],
      [],
      "2026-12-08",
    );

    expect(summary.pregnant.map((row) => row.name)).toEqual(["Asha", "Zoya"]);
    expect(summary.pregnant[0]?.lastBp).toBeNull();
    const csv = summaryCsv(summary);
    expect(csv).toContain("Asha");
    expect(csv.split("\r\n")[1]).toContain("—");
  });

  it("escapes commas, quotes, newlines and spreadsheet formulas", () => {
    expect(csvCell('=SUM(A1,"x")\nnext')).toBe('"\'=SUM(A1,""x"")\nnext"');
    expect(csvCell("plain")).toBe("plain");

    const summary = buildAnmSummary(
      [
        patient({
          id: "formula",
          name: "=cmd",
          phonetic_key: "cmd",
          tola_address: 'Tola, "A"\nline',
        }),
      ],
      [],
      "2026-12-08",
    );
    const csv = summaryCsv(summary);
    expect(csv).toContain("'=cmd");
    expect(csv).toContain('"Rampur / Tola, ""A""\nline"');
  });

  it("uses stable columns and includes the disclaimer", () => {
    const csv = summaryCsv({ pregnant: [], newborns: [] });
    expect(csv.split("\r\n")[0]).toBe(CSV_COLUMNS.join(","));
    expect(csv).toContain(SUMMARY_DISCLAIMER);
    expect(csv).toContain("Disclaimer");
  });
});
