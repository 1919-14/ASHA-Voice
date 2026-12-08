import { describe, expect, it } from "vitest";

import type { ExtractResponse, FieldOut } from "../api/types";
import {
  extractOfflineLite,
  mergeServerExtraction,
  offlineLiteNotice,
} from "./offlineLite";

function serverResponse(fields: FieldOut[]): ExtractResponse {
  return {
    normalized_transcript: "server",
    fields,
    readback_plan: [],
    danger_alerts: [],
    meta: {
      visit_kind: "general",
      readback_cap: fields.length,
      thresholds: { green: 0.8, amber: 0.5 },
      engine: "rules",
      llm_status: "disabled",
    },
  };
}

describe("offline-lite extraction", () => {
  it("parses the six digit-only measurements", () => {
    const response = extractOfflineLite(
      "BP 150/100, weight 55 kg, temp 102, baby 12 days, Hb 9.4, pregnancy 7 mahine",
    );

    expect(response?.fields.map((field) => field.name)).toEqual([
      "bp",
      "weight_kg",
      "temp_c",
      "baby_age_days",
      "hb_level",
      "pregnancy_months",
    ]);
    expect(response?.fields.find((field) => field.name === "temp_c")?.value).toBe(38.9);
    expect(response?.fields.find((field) => field.name === "bp")?.value).toEqual({
      sys: 150,
      dia: 100,
    });
  });

  it("forces every result amber with the offline_lite reason", () => {
    const response = extractOfflineLite("BP 120/80 Hb 11.5");

    expect(response?.fields).toHaveLength(2);
    for (const field of response?.fields ?? []) {
      expect(field.status).toBe("amber");
      expect(field.reasons).toContain("offline_lite");
      expect(field.needs_readback).toBe(true);
    }
    expect(response?.meta.engine).toBe("offline_lite");
    expect(offlineLiteNotice("en")).toContain("Offline, limited");
  });

  it("returns no fields for free text or implausible digits", () => {
    expect(extractOfflineLite("Sunita theek hai, kal PHC jaana hai")).toBeNull();
    expect(extractOfflineLite("BP 10/2, temp 120, weight 0 kg, Hb 40")).toBeNull();
  });
});

describe("server replacement", () => {
  it("replaces an offline value and reason without duplicating the field", () => {
    const local = extractOfflineLite("BP 150/100")!;
    const server = serverResponse([
      {
        name: "bp",
        value: { sys: 120, dia: 80 },
        display: "120/80",
        confidence: 0.95,
        status: "green",
        reasons: [],
        needs_readback: false,
      },
    ]);

    const merged = mergeServerExtraction(local, server);

    expect(merged.fields.filter((field) => field.name === "bp")).toHaveLength(1);
    expect(merged.fields[0]?.value).toEqual({ sys: 120, dia: 80 });
    expect(merged.fields[0]?.status).toBe("green");
    expect(merged.fields[0]?.reasons).not.toContain("offline_lite");
  });

  it("keeps an offline field the server did not return, once", () => {
    const local = extractOfflineLite("BP 150/100 Hb 9.4")!;
    const merged = mergeServerExtraction(local, serverResponse([]));

    expect(merged.fields.map((field) => field.name)).toEqual(["bp", "hb_level"]);
  });
});
