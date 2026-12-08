import { describe, expect, it } from "vitest";

import { buildVisitRecord, priorFromRecord } from "./storage";
import { initialState } from "../state/visitMachine";

const OPEN_ISSUE = {
  code: "fever",
  opened_at: "2026-12-05",
  missing_fields: ["temp_c"],
  status: "open" as const,
};

describe("local-only location in a record", () => {
  it("persists it so the map can be opened later", () => {
    const location = {
      lat: 28.6139,
      lng: 77.209,
      accuracy_m: 15,
      captured_at: "2026-12-08T10:00:00.000Z",
    };
    const record = buildVisitRecord(
      { ...initialState(), localLocation: location },
      null,
      Date.parse("2026-12-08T10:00:00Z"),
    );

    expect(record.local_location).toEqual(location);
  });
});

describe("open issues in a record", () => {
  it("persists the active list and sends it back as prior", () => {
    const state = { ...initialState(), openIssues: [OPEN_ISSUE] };
    const record = buildVisitRecord(state, null, Date.parse("2026-12-07T10:00:00Z"));

    expect(record.open_issues).toEqual([OPEN_ISSUE]);
    expect(priorFromRecord(record)?.open_issues).toEqual([OPEN_ISSUE]);
  });

  it("treats an older record without open issues as empty", () => {
    const state = initialState();
    const record = buildVisitRecord(state, null, Date.parse("2026-12-07T10:00:00Z"));
    delete record.open_issues;

    expect(priorFromRecord(record)?.open_issues).toEqual([]);
  });
});
