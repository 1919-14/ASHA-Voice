import { describe, expect, it } from "vitest";

import { KEYPAD_MAX_LENGTH, keypadKeys, parseEntry, pressKey } from "./keypad";

describe("keypadKeys", () => {
  it("gives BP a slash and no dot", () => {
    const keys = keypadKeys("bp");
    expect(keys).toContain("/");
    expect(keys).not.toContain(".");
  });

  it("gives weight a dot for decimals", () => {
    expect(keypadKeys("weight_kg")).toContain(".");
  });

  it("gives plain numeric fields only digits", () => {
    const keys = keypadKeys("pregnancy_months");
    expect(keys).toContain("0");
    expect(keys).not.toContain("/");
    expect(keys).not.toContain(".");
  });
});

describe("pressKey", () => {
  it("appends digits", () => {
    expect(pressKey("15", "0", "bp")).toBe("150");
  });

  it("deletes the last character", () => {
    expect(pressKey("150", "del", "bp")).toBe("15");
  });

  it("clears everything", () => {
    expect(pressKey("150", "clear", "pregnancy_months")).toBe("");
  });

  it("refuses a second slash", () => {
    expect(pressKey("150/", "/", "bp")).toBe("150/");
  });

  it("refuses a slash on a non-BP field", () => {
    expect(pressKey("15", "/", "weight_kg")).toBe("15");
  });

  it("refuses a leading slash", () => {
    expect(pressKey("", "/", "bp")).toBe("");
  });

  it("stops at the maximum length", () => {
    const full = "1".repeat(KEYPAD_MAX_LENGTH);
    expect(pressKey(full, "2", "pregnancy_months")).toBe(full);
  });
});

describe("parseEntry", () => {
  it("parses a blood pressure into sys and dia", () => {
    expect(parseEntry("bp", "150/100")).toEqual({
      value: { sys: 150, dia: 100 },
      display: "150/100",
    });
  });

  it("rejects a BP without both numbers", () => {
    expect(parseEntry("bp", "150")).toBeNull();
    expect(parseEntry("bp", "150/")).toBeNull();
    expect(parseEntry("bp", "/100")).toBeNull();
  });

  it("rejects a BP with implausible width", () => {
    expect(parseEntry("bp", "1/2")).toBeNull();
    expect(parseEntry("bp", "1500/1000")).toBeNull();
  });

  it("parses counts as whole numbers", () => {
    expect(parseEntry("baby_age_days", "10")).toEqual({ value: 10, display: "10" });
    expect(parseEntry("pregnancy_months", "7")).toEqual({ value: 7, display: "7" });
  });

  it("keeps weight as a decimal", () => {
    expect(parseEntry("weight_kg", "55.5")).toEqual({ value: 55.5, display: "55.5" });
  });

  it("normalises a keypad temperature to Celsius", () => {
    expect(parseEntry("temp_c", "102")).toEqual({ value: 38.9, display: "38.9°C" });
    expect(parseEntry("temp_c", "38.5")).toEqual({ value: 38.5, display: "38.5°C" });
  });

  it("rejects zero and non-numeric input", () => {
    expect(parseEntry("weight_kg", "0")).toBeNull();
    expect(parseEntry("pregnancy_months", "abc")).toBeNull();
  });

  it("rejects an empty buffer", () => {
    expect(parseEntry("bp", "   ")).toBeNull();
  });

  it("accepts typed text for a free-text field", () => {
    expect(parseEntry("name", "Sunita")).toEqual({ value: "Sunita", display: "Sunita" });
  });

  it("requires an ISO date for next_visit", () => {
    expect(parseEntry("next_visit", "2026-12-05")).toEqual({
      value: "2026-12-05",
      display: "2026-12-05",
    });
    expect(parseEntry("next_visit", "05/12/2026")).toBeNull();
  });
});
