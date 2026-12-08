import { describe, expect, it } from "vitest";

import type { VisitRecord } from "../api/types";
import { buildCheckToday } from "./checkToday";
import type { Patient } from "./patients";

const patient: Patient = {
  id: "patient-1",
  worker_id: "worker-1",
  name: "Sunita",
  phonetic_key: "sunita",
  village: "Rampur",
  active_track: "ANC",
  lmp_date: "2026-06-01",
  created_at: "2026-06-01T10:00:00.000Z",
  updated_at: "2026-06-01T10:00:00.000Z",
};

function visit(overrides: Partial<VisitRecord> = {}): VisitRecord {
  return {
    id: "visit-1",
    saved_at: "2026-12-06T10:00:00.000Z",
    visit_kind: "antenatal",
    transcript: "sunita",
    lang: "hinglish",
    noise_level: "low",
    asr_confidence: 0.8,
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

describe("what to check today", () => {
  it("puts an overdue due visit first", () => {
    const items = buildCheckToday([patient], [], "2026-12-08", "hinglish");
    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("due");
    expect(items[0]?.patientId).toBe("patient-1");
    expect(items[0]?.text).toContain("window nikal gayi");
  });

  it("follows up a recent danger sign", () => {
    const items = buildCheckToday(
      [],
      [
        visit({
          alerts: ["test"],
        }),
      ],
      "2026-12-08",
      "en",
    );
    expect(items[0]?.kind).toBe("danger-followup");
    expect(items[0]?.recordId).toBe("visit-1");
    expect(items[0]?.text).toContain("Check again today");
  });

  it("keeps at most two and follows the fixed order", () => {
    const items = buildCheckToday(
      [patient],
      [
        visit({
          alerts: ["test"],
          fields: [
            { name: "name", value: "Sunita", display: "Sunita", status: "green", corrected: false },
            { name: "village", value: "Rampur", display: "Rampur", status: "green", corrected: false },
            { name: "bp", value: null, display: "", status: "amber", corrected: false },
          ],
        }),
      ],
      "2026-12-08",
      "hinglish",
    );
    expect(items).toHaveLength(2);
    expect(items.map((item) => item.kind)).toEqual(["due", "danger-followup"]);
  });

  it("falls back to an unresolved low-confidence field", () => {
    const items = buildCheckToday(
      [],
      [
        visit({
          fields: [
            { name: "name", value: "Sunita", display: "Sunita", status: "green", corrected: false },
            { name: "village", value: "Rampur", display: "Rampur", status: "green", corrected: false },
            { name: "bp", value: null, display: "", status: "amber", corrected: false },
          ],
        }),
      ],
      "2026-12-08",
      "hinglish",
    );
    expect(items[0]?.kind).toBe("confidence-followup");
    expect(items[0]?.recordId).toBe("visit-1");
    expect(items[0]?.text).toContain("field clear nahi tha");
  });

  it("shows nothing when there is nothing local to check", () => {
    expect(buildCheckToday([], [], "2026-12-08", "hinglish")).toEqual([]);
  });

  it("does not diagnose or shame the worker", () => {
    const items = buildCheckToday([patient], [], "2026-12-08", "en");
    const text = items.map((item) => item.text).join(" ");
    expect(text).not.toMatch(/diagnos|high risk|unsafe|noncompliant/i);
  });

  it("uses the worker's language", () => {
    expect(buildCheckToday([patient], [], "2026-12-08", "hi")[0]?.text).toContain("जाँच");
    expect(buildCheckToday([patient], [], "2026-12-08", "en")[0]?.text).toContain("Check her today");
  });
});
