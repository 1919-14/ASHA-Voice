import { describe, expect, it } from "vitest";

import type { FieldOut } from "../api/types";
import {
  initialManualDraft,
  manualFieldsFor,
  parseManualDraft,
} from "./manualForm";

function field(name: string, value: unknown, display = String(value)): FieldOut {
  return {
    name,
    value,
    display,
    confidence: 0.9,
    status: "green",
    reasons: [],
    needs_readback: false,
  };
}

describe("manual form fields", () => {
  it("shows the ANC fields and the shared fields", () => {
    const names = manualFieldsFor("antenatal").map((entry) => entry.name);
    expect(names).toContain("name");
    expect(names).toContain("lmp_date");
    expect(names).toContain("bp");
    expect(names).toContain("symptoms");
    expect(names).toContain("conditions");
    expect(names).toContain("next_visit");
    expect(names).not.toContain("baby_age_days");
  });

  it("shows HBNC dropdowns and keeps extracted extra fields visible", () => {
    const fields = manualFieldsFor("newborn", [field("blood_sugar", 140)]);
    const names = fields.map((entry) => entry.name);
    expect(names).toContain("cord_condition");
    expect(names).toContain("breastfeeding");
    expect(names).toContain("vaccines_given");
    expect(names).toContain("blood_sugar");
  });

  it("prefills extracted values and the active conditions", () => {
    const draft = initialManualDraft(
      [
        { field: field("name", "Sunita"), value: "Sunita", display: "Sunita" },
        {
          field: field("bp", { sys: 150, dia: 100 }),
          value: { sys: 150, dia: 100 },
          display: "150/100",
        },
        {
          field: field("symptoms", ["headache"]),
          value: ["headache"],
          display: "headache",
        },
      ],
      ["diabetes"],
    );

    expect(draft.text.name).toBe("Sunita");
    expect(draft.text.bp).toBe("150/100");
    expect(draft.selected.symptoms).toEqual(["headache"]);
    expect(draft.selected.conditions).toEqual(["diabetes"]);
  });

  it("keeps procedures and medicines in the form and prefills them", () => {
    const names = manualFieldsFor("general").map((entry) => entry.name);
    expect(names).toContain("procedures");
    expect(names).toContain("medications");

    const draft = initialManualDraft(
      [
        {
          field: field("procedures", ["angioplasty"]),
          value: ["angioplasty"],
          display: "Angioplasty",
        },
        {
          field: field("medications", ["metformin", "insulin"]),
          value: ["metformin", "insulin"],
          display: "Metformin, Insulin",
        },
      ],
      [],
    );

    expect(draft.selected.procedures).toEqual(["angioplasty"]);
    expect(draft.selected.medications).toEqual(["metformin", "insulin"]);
  });

  it("parses typed values and rejects invalid numbers and dates", () => {
    const fields = manualFieldsFor("antenatal");
    const valid = parseManualDraft(
      fields,
      {
        text: { name: "Sunita", weight_kg: "55", bp: "150/100", next_visit: "2026-12-20" },
        selected: { symptoms: ["headache", "fever"] },
      },
      "en",
    );
    expect(valid.errors).toEqual([]);
    expect(valid.entries.find((entry) => entry.name === "weight_kg")?.value).toBe(55);
    expect(valid.entries.find((entry) => entry.name === "bp")?.value).toEqual({
      sys: 150,
      dia: 100,
    });
    expect(valid.entries.find((entry) => entry.name === "symptoms")?.value).toEqual([
      "headache",
      "fever",
    ]);

    const invalid = parseManualDraft(
      fields,
      { text: { weight_kg: "abc", next_visit: "2020-01-01" }, selected: {} },
      "en",
    );
    expect(invalid.errors).toContain("weight_kg");
    expect(invalid.errors).toContain("next_visit");
  });
});
