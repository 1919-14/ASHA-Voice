import { describe, expect, it } from "vitest";

import { parseTemperature } from "./temperature";

describe("temperature entry", () => {
  it("keeps a Celsius reading", () => {
    expect(parseTemperature("38.5")).toEqual({ value: 38.5, display: "38.5°C" });
  });

  it("treats a high unmarked reading as Fahrenheit", () => {
    expect(parseTemperature("102")).toEqual({ value: 38.9, display: "38.9°C" });
    expect(parseTemperature("102 F")).toEqual({ value: 38.9, display: "38.9°C" });
  });

  it("never accepts zero or empty input", () => {
    expect(parseTemperature("0")).toBeNull();
    expect(parseTemperature("")).toBeNull();
  });
});
