import { describe, expect, it } from "vitest";

import type { RecordField, VisitRecord } from "../api/types";
import incentives from "../data/incentives.json";
import {
  formatInr,
  milestoneProgress,
  monthRange,
  type IncentiveData,
} from "./milestones";

const DATA = incentives as unknown as IncentiveData;

function field(name: string, value: unknown): RecordField {
  return { name, value, display: String(value), status: "green", corrected: false };
}

function visit(
  id: string,
  savedAt: string,
  kind: string,
  fields: RecordField[] = [],
): VisitRecord {
  return {
    id,
    saved_at: savedAt,
    visit_kind: kind,
    transcript: "",
    lang: "hinglish",
    noise_level: "low",
    asr_confidence: 0.9,
    fields,
    corrections: 0,
    readbacks: 0,
    alerts: [],
    duration_ms: null,
    pending: false,
    sync_error: null,
  };
}

describe("monthly milestones", () => {
  it("uses calendar month boundaries, not a rolling 30 days", () => {
    expect(monthRange("2026-02-08")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthRange("2026-12-08")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("counts only visits in the selected calendar month", () => {
    const records = [
      visit("dec-anc", "2026-12-01T00:30:00+00:00", "antenatal"),
      visit("dec-anc-2", "2026-12-31T23:00:00+00:00", "anc"),
      visit("jan-anc", "2027-01-01T00:00:00+00:00", "antenatal"),
      visit("nov-anc", "2026-11-30T23:00:00+00:00", "antenatal"),
      visit("dec-delivery", "2026-12-03T10:00:00+00:00", "general", [
        field("delivery_place", "PHC"),
      ]),
      visit("dec-hbnc", "2026-12-04T10:00:00+00:00", "newborn", [
        field("baby_age_days", 6),
      ]),
      visit("dec-immun", "2026-12-05T10:00:00+00:00", "immunisation", [
        field("vaccines_given", ["BCG"]),
      ]),
    ];

    const rows = milestoneProgress(records, "2026-12-08", DATA, "en");
    const anc = rows.find((row) => row.id === "anc_visits");
    const delivery = rows.find((row) => row.id === "institutional_delivery");
    const hbnc = rows.find((row) => row.id === "hbnc_visits");
    const immun = rows.find((row) => row.id === "immunisation_entries");

    expect(anc).toMatchObject({ completed: 2, target: 4, due: 2 });
    expect(delivery).toMatchObject({ completed: 1, due: 0 });
    expect(hbnc).toMatchObject({ completed: 1, target: 6, due: 5 });
    expect(immun).toMatchObject({ completed: 1, due: 0 });
  });

  it("uses seven HBNC visits when a caesarean delivery is recorded", () => {
    const records = [
      visit("hbnc-c", "2026-12-04T10:00:00+00:00", "newborn", [
        field("delivery_place", "C-section"),
      ]),
    ];

    const row = milestoneProgress(records, "2026-12-08", DATA, "en").find(
      (entry) => entry.id === "hbnc_visits",
    );
    expect(row).toMatchObject({ completed: 1, target: 7, due: 6 });
  });

  it("does not expose an amount without a non-empty official source", () => {
    const rows = milestoneProgress([], "2026-12-08", DATA, "en");
    expect(rows.every((row) => row.amountInr === null)).toBe(true);

    const sourced: IncentiveData = {
      milestones: [
        {
          id: "anc_visits",
          label_en: "ANC visits",
          label_hinglish: "ANC visits",
          target: 4,
          target_csection: null,
          amount_inr: 1500,
          source: "",
        },
      ],
    };
    expect(milestoneProgress([], "2026-12-08", sourced, "en")[0]?.amountInr).toBeNull();
  });

  it("formats a sourced amount only when both fields exist", () => {
    const sourced: IncentiveData = {
      milestones: [
        {
          id: "anc_visits",
          label_en: "ANC visits",
          label_hinglish: "ANC visits",
          target: 4,
          target_csection: null,
          amount_inr: 1500,
          source: "Demo source, 2026",
        },
      ],
    };
    const row = milestoneProgress([], "2026-12-08", sourced, "en")[0];
    expect(row?.amountInr).toBe(1500);
    expect(row?.source).toBe("Demo source, 2026");
    expect(formatInr(1500)).toContain("1,500");
  });
});
