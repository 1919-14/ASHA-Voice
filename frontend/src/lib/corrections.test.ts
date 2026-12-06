import { describe, expect, it } from "vitest";

import { parseCorrection } from "./corrections";

describe("parseCorrection", () => {
  it("reads blood pressure in the shapes people type", () => {
    expect(parseCorrection("bp", "120/80")).toEqual({
      value: { sys: 120, dia: 80 },
      display: "120/80",
    });
    expect(parseCorrection("bp", "120 by 80")?.value).toEqual({ sys: 120, dia: 80 });
    expect(parseCorrection("bp", "120-80")?.display).toBe("120/80");
  });

  it("normalises a typed temperature to Celsius", () => {
    expect(parseCorrection("temp_c", "102")).toEqual({ value: 38.9, display: "38.9°C" });
    expect(parseCorrection("temp_c", "38.5 C")).toEqual({
      value: 38.5,
      display: "38.5°C",
    });
  });

  it("reads a name as text, which the keypad could never do", () => {
    expect(parseCorrection("name", "Ram")?.value).toBe("Ram");
    expect(parseCorrection("village", "Kodariya")?.value).toBe("Kodariya");
  });

  it("reads numbers with units mixed in", () => {
    expect(parseCorrection("weight_kg", "55.5 kg")?.value).toBe(55.5);
    expect(parseCorrection("pregnancy_months", "7 mahine")?.value).toBe(7);
  });

  it("splits symptom codes", () => {
    expect(parseCorrection("symptoms", "headache, fever")?.value).toEqual([
      "headache",
      "fever",
    ]);
  });

  it("rejects empty or unusable input", () => {
    expect(parseCorrection("name", "   ")).toBeNull();
    expect(parseCorrection("bp", "sahi hai")).toBeNull();
  });
});
