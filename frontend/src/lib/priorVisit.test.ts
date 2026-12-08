import { describe, expect, it } from "vitest";

import type { VisitRecord } from "../api/types";
import { buildPriorVisitLine } from "./priorVisit";

function visit(overrides: Partial<VisitRecord> = {}): VisitRecord {
  return {
    id: "prior-1",
    saved_at: "2026-11-12T10:00:00.000Z",
    visit_kind: "antenatal",
    transcript: "sunita",
    lang: "hinglish",
    noise_level: "low",
    asr_confidence: 0.9,
    fields: [
      { name: "name", value: "Sunita", display: "Sunita", status: "green", corrected: false },
      { name: "village", value: "Rampur", display: "Rampur", status: "green", corrected: false },
      { name: "bp", value: { sys: 130, dia: 85 }, display: "130/85", status: "green", corrected: false },
      { name: "weight_kg", value: 54, display: "54", status: "green", corrected: false },
    ],
    conditions_active: [],
    open_issues: [],
    corrections: 0,
    readbacks: 0,
    alerts: [],
    duration_ms: null,
    pending: false,
    sync_error: null,
    ...overrides,
  };
}

describe("previous visit line", () => {
  it("shows the prior date, vitals and EDD countdown", () => {
    const line = buildPriorVisitLine(
      [visit()],
      "Sunita",
      "Rampur",
      "hinglish",
      "2026-12-08",
      undefined,
      {
        id: "patient-1",
        worker_id: "worker-1",
        name: "Sunita",
        phonetic_key: "sunita",
        village: "Rampur",
        active_track: "ANC",
        edd: "2026-12-19",
        created_at: "2026-11-12T10:00:00.000Z",
        updated_at: "2026-11-12T10:00:00.000Z",
      },
    );

    expect(line.hasContent).toBe(true);
    expect(line.text).toContain("12 Nov");
    expect(line.text).toContain("BP 130/85");
    expect(line.text).toContain("vajan 54 kg");
    expect(line.text).toContain("Delivery mein 11 din bache hain");
  });

  it("returns nothing for a first visit", () => {
    const line = buildPriorVisitLine([], "Sunita", "Rampur", "hinglish", "2026-12-08");
    expect(line.hasContent).toBe(false);
    expect(line.text).toBe("");
  });

  it("does not invent missing vitals or anchors", () => {
    const line = buildPriorVisitLine(
      [visit({ fields: [
        { name: "name", value: "Sunita", display: "Sunita", status: "green", corrected: false },
        { name: "village", value: "Rampur", display: "Rampur", status: "green", corrected: false },
      ] })],
      "Sunita",
      "Rampur",
      "hinglish",
      "2026-12-08",
    );
    expect(line.text).toContain("Pichli visit (12 Nov).");
    expect(line.text).not.toContain("BP");
    expect(line.text).not.toContain("Delivery");
  });

  it("has English and Hindi variants without a diagnosis", () => {
    const english = buildPriorVisitLine(
      [visit()],
      "Sunita",
      "Rampur",
      "en",
      "2026-12-08",
      undefined,
      {
        id: "patient-1",
        worker_id: "worker-1",
        name: "Sunita",
        phonetic_key: "sunita",
        village: "Rampur",
        active_track: "ANC",
        edd: "2026-12-19",
        created_at: "2026-11-12T10:00:00.000Z",
        updated_at: "2026-11-12T10:00:00.000Z",
      },
    );
    const hindi = buildPriorVisitLine(
      [visit()],
      "Sunita",
      "Rampur",
      "hi",
      "2026-12-08",
    );

    expect(english.text).toContain("Last visit");
    expect(english.text).toContain("11 days until delivery");
    expect(hindi.text).toContain("पिछली विज़िट");
    expect(hinglishIsNotDiagnosis(hindi.text)).toBe(true);
  });

  it("excludes the current visit and uses the latest prior one", () => {
    const older = visit({ id: "older", saved_at: "2026-10-01T10:00:00.000Z" });
    const newer = visit({ id: "newer", saved_at: "2026-11-20T10:00:00.000Z" });
    const line = buildPriorVisitLine(
      [older, newer],
      "Sunita",
      "Rampur",
      "hinglish",
      "2026-12-08",
      "current",
    );
    expect(line.text).toContain("20 Nov");
  });

  it("uses the patient's DOB for a newborn", () => {
    const line = buildPriorVisitLine(
      [visit({ visit_kind: "newborn" })],
      "Sunita",
      "Rampur",
      "hinglish",
      "2026-12-08",
      undefined,
      {
        id: "patient-1",
        worker_id: "worker-1",
        name: "Sunita",
        phonetic_key: "sunita",
        village: "Rampur",
        active_track: "HBNC",
        dob: "2026-11-21",
        created_at: "2026-11-21T10:00:00.000Z",
        updated_at: "2026-11-21T10:00:00.000Z",
      },
    );
    expect(line.text).toContain("Bachcha 17 din ka hai");
  });
});

function hinglishIsNotDiagnosis(text: string): boolean {
  return !/improving|worsening|better|diagnos/i.test(text);
}
