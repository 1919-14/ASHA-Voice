import { describe, expect, it } from "vitest";

import type { VisitRecord } from "../api/types";
import { median, sessionMetrics } from "./metrics";

function record(over: Partial<VisitRecord> = {}): VisitRecord {
  return {
    id: "visit_1",
    saved_at: "2026-11-29T01:00:00.000Z",
    visit_kind: "antenatal",
    transcript: "sunita",
    lang: "hinglish",
    noise_level: "low",
    asr_confidence: 0.81,
    fields: [],
    corrections: 0,
    readbacks: 0,
    alerts: [],
    duration_ms: null,
    pending: false,
    sync_error: null,
    ...over,
  };
}

describe("median", () => {
  it("returns null for no values", () => {
    expect(median([])).toBeNull();
  });

  it("takes the middle of an odd list", () => {
    expect(median([40, 10, 30])).toBe(30);
  });

  it("averages the middle two of an even list", () => {
    expect(median([40, 20])).toBe(30);
  });
});

describe("sessionMetrics", () => {
  it("is zero everywhere for no records", () => {
    expect(sessionMetrics([])).toEqual({
      records: 0,
      fields: 0,
      autoAccepted: 0,
      readback: 0,
      corrections: 0,
      medianSeconds: null,
    });
  });

  it("matches a hand calculation", () => {
    /*
     * Two visits:
     *   visit 1: name green (auto), bp green but corrected (not auto) -> auto 1
     *   visit 2: name green, weight green                              -> auto 2
     *   fields 4, readbacks 1 + 2 = 3, corrections 1, auto accepted 1 + 2 = 3
     *   durations 40 s and 20 s -> median 30 s
     */
    const records = [
      record({
        id: "v1",
        readbacks: 1,
        corrections: 1,
        duration_ms: 40_000,
        fields: [
          { name: "name", value: "Sunita", display: "Sunita", status: "green", corrected: false },
          {
            name: "bp",
            value: { sys: 150, dia: 100 },
            display: "150/100",
            status: "green",
            corrected: true,
          },
        ],
      }),
      record({
        id: "v2",
        readbacks: 2,
        corrections: 0,
        duration_ms: 20_000,
        fields: [
          { name: "name", value: "Meena", display: "Meena", status: "green", corrected: false },
          { name: "weight_kg", value: 55, display: "55", status: "green", corrected: false },
        ],
      }),
    ];

    expect(sessionMetrics(records)).toEqual({
      records: 2,
      fields: 4,
      autoAccepted: 3,
      readback: 3,
      corrections: 1,
      medianSeconds: 30,
    });
  });

  it("does not count a corrected green field as auto accepted", () => {
    const metrics = sessionMetrics([
      record({
        fields: [
          { name: "bp", value: 1, display: "1", status: "green", corrected: true },
          { name: "name", value: "x", display: "x", status: "green", corrected: false },
          { name: "bp", value: 1, display: "1", status: "red", corrected: false },
        ],
      }),
    ]);

    expect(metrics.autoAccepted).toBe(1);
    expect(metrics.fields).toBe(3);
  });

  it("ignores records without a duration when taking the median", () => {
    const metrics = sessionMetrics([
      record({ duration_ms: 10_000 }),
      record({ id: "b", duration_ms: null }),
    ]);

    expect(metrics.medianSeconds).toBe(10);
  });
});
