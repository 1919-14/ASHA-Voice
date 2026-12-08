import { describe, expect, it } from "vitest";

import type { VisitRecord } from "../api/types";
import { buildDueSoon, groupDueSoon } from "./dueSoon";
import type { Patient } from "./patients";

function patient(overrides: Partial<Patient> = {}): Patient {
  return {
    id: "patient-1",
    worker_id: "worker-1",
    name: "Sunita",
    phonetic_key: "sunita",
    village: "Rampur",
    active_track: "ANC",
    lmp_date: "2026-09-01",
    created_at: "2026-09-01T10:00:00.000Z",
    updated_at: "2026-09-01T10:00:00.000Z",
    ...overrides,
  };
}

function visit(overrides: Partial<VisitRecord> = {}): VisitRecord {
  return {
    id: "visit-1",
    saved_at: "2026-11-20T10:00:00.000Z",
    visit_kind: "antenatal",
    transcript: "sunita",
    lang: "hinglish",
    noise_level: "low",
    asr_confidence: 0.9,
    fields: [
      { name: "name", value: "Sunita", display: "Sunita", status: "green", corrected: false },
      { name: "village", value: "Rampur", display: "Rampur", status: "green", corrected: false },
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

describe("Due Soon", () => {
  it("puts the next ANC window in the next seven days", () => {
    const result = buildDueSoon([patient()], [], "2026-11-20");
    expect(result.items[0]?.windowId).toBe("anc_1");
    expect(result.items[0]?.bucket).toBe("soon");
    expect(result.items[0]?.windowStart).toBe("2026-11-24");
    expect(result.items[0]?.visitNumber).toBe(1);
    expect(result.items[0]?.visitCount).toBe(4);
  });

  it("marks a passed window overdue", () => {
    const result = buildDueSoon([patient({ lmp_date: "2026-06-01" })], [], "2026-12-08");
    expect(result.items[0]?.windowId).toBe("anc_1");
    expect(result.items[0]?.bucket).toBe("overdue");
  });

  it("moves to the next window after a visit starts the first one", () => {
    const result = buildDueSoon(
      [patient()],
      [visit({ saved_at: "2026-11-25T10:00:00.000Z" })],
      "2026-12-01",
    );
    expect(result.items[0]?.windowId).toBe("anc_2");
  });

  it("shows an HBNC day window from the baby's DOB", () => {
    const newborn = patient({ active_track: "HBNC", dob: "2026-11-21" });
    delete newborn.lmp_date;
    const result = buildDueSoon(
      [newborn],
      [visit({ saved_at: "2026-11-24T10:00:00.000Z" })],
      "2026-12-08",
    );
    expect(result.items[0]?.windowId).toBe("hbnc_7");
    expect(result.items[0]?.windowStart).toBe("2026-11-27");
    expect(result.items[0]?.bucket).toBe("overdue");
  });

  it("keeps a future window out of the urgent groups", () => {
    const result = buildDueSoon([patient({ lmp_date: "2026-12-01" })], [], "2026-12-08");
    expect(result.items[0]?.bucket).toBe("not_due");
    expect(groupDueSoon(result.items).next7).toHaveLength(0);
  });

  it("reports patients without an anchor instead of guessing", () => {
    const sparse = patient();
    delete sparse.lmp_date;
    const result = buildDueSoon([sparse], [], "2026-12-08");
    expect(result.items).toHaveLength(0);
    expect(result.unscheduled).toHaveLength(1);
    expect(result.reviewedByClinician).toBe(false);
  });

  it("groups by urgency and uses an injectable date", () => {
    const result = buildDueSoon(
      [patient(), patient({ id: "patient-2", name: "Meena", lmp_date: "2026-06-01" })],
      [],
      "2026-11-20",
    );
    const groups = groupDueSoon(result.items);
    expect(groups.next7).toHaveLength(1);
    expect(groups.overdue).toHaveLength(1);
  });

  it("stops when all four ANC windows have been visited", () => {
    const result = buildDueSoon(
      [patient({ lmp_date: "2026-01-01" })],
      [visit({ saved_at: "2026-10-15T10:00:00.000Z" })],
      "2026-12-08",
    );
    expect(result.items).toHaveLength(0);
    expect(result.unscheduled).toHaveLength(1);
  });
});
