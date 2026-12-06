import { afterEach, describe, expect, it } from "vitest";

import { isSharing, reportFor, setSharing } from "./federated";

afterEach(() => setSharing(false));

describe("the opt-in switch", () => {
  it("is off by default and round-trips", () => {
    expect(isSharing()).toBe(false);
    setSharing(true);
    expect(isSharing()).toBe(true);
    setSharing(false);
    expect(isSharing()).toBe(false);
  });
});

describe("the simulated report", () => {
  it("clips one device's count before adding noise", () => {
    const report = reportFor({ name: 50, bp: 2 }, 1, () => 0.5);
    expect(report.epsilon).toBe(1);
    expect(report.entries).toEqual([
      { key: "name", kind: "field", count: 10 },
      { key: "bp", kind: "field", count: 2 },
    ]);
    expect(report.device_id.length).toBeGreaterThan(0);
  });

  it("drops a count that noise pushes to zero", () => {
    const report = reportFor({ bp: 1 }, 1, () => 0.001);
    expect(report.entries).toEqual([]);
  });
});
