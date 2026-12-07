import { describe, expect, it } from "vitest";

import { parseTemperature } from "./temperature";

describe("temperature entry", () => {
  it("keeps a Celsius reading", () => {
    expect(parseTemperature("38.5")).toEqual({ value: 38.5, display: "38.5°C" });
  });

  it("treats an unmarked reading in the Fahrenheit range as Fahrenheit", () => {
    expect(parseTemperature("102")).toEqual({ value: 38.9, display: "38.9°C" });
    expect(parseTemperature("102 F")).toEqual({ value: 38.9, display: "38.9°C" });
    expect(parseTemperature("100")).toEqual({ value: 37.8, display: "37.8°C" });
  });

  it("respects an explicit unit but range-checks it", () => {
    expect(parseTemperature("38.5 C")).toEqual({ value: 38.5, display: "38.5°C" });
    expect(parseTemperature("100 C")).toBeNull();
    expect(parseTemperature("120 F")).toBeNull();
  });

  it("never accepts an impossible unmarked reading", () => {
    expect(parseTemperature("120")).toBeNull();
    expect(parseTemperature("45")).toBeNull();
    expect(parseTemperature("89")).toBeNull();
    expect(parseTemperature("112")).toBeNull();
  });

  it("includes the plausible bounds", () => {
    expect(parseTemperature("32")?.value).toBe(32);
    expect(parseTemperature("44")?.value).toBe(44);
  });

  it("never accepts zero or empty input", () => {
    expect(parseTemperature("0")).toBeNull();
    expect(parseTemperature("")).toBeNull();
  });
});
