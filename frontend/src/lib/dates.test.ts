import { describe, expect, it } from "vitest";

import { addDays, dateOfTimestamp, daysBetween, isIsoDate, lastDays, monthToDate } from "./dates";

describe("date-only helpers", () => {
  it("accepts real calendar dates and rejects impossible ones", () => {
    expect(isIsoDate("2026-12-07")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("07/12/2026")).toBe(false);
  });

  it("adds days across a month boundary", () => {
    expect(addDays("2026-11-29", 3)).toBe("2026-12-02");
    expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
  });

  it("counts whole days, including negative ones", () => {
    expect(daysBetween("2026-12-07", "2026-12-10")).toBe(3);
    expect(daysBetween("2026-12-07", "2026-12-07")).toBe(0);
    expect(daysBetween("2026-12-07", "2026-12-05")).toBe(-2);
  });

  it("builds the inclusive presets", () => {
    expect(lastDays("2026-12-07", 7)).toEqual({
      from: "2026-12-01",
      to: "2026-12-07",
    });
    expect(lastDays("2026-12-07", 30).from).toBe("2026-11-08");
    expect(monthToDate("2026-12-07")).toEqual({
      from: "2026-12-01",
      to: "2026-12-07",
    });
  });

  it("reads a stored instant as the worker's local day", () => {
    expect(dateOfTimestamp("2026-12-07T12:00:00")).toBe("2026-12-07");
    expect(dateOfTimestamp("not a date")).toBe("");
  });
});
