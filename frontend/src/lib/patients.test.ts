import { describe, expect, it } from "vitest";

import type { VisitRecord } from "../api/types";
import {
  createMemoryPatientStore,
  createPatient,
  dobFromAge,
  eddFromLmp,
  findForInput,
  matchPatients,
  mergePatient,
  migratePatients,
  type Patient,
} from "./patients";

function visit(overrides: Partial<VisitRecord> = {}): VisitRecord {
  return {
    id: "visit-1",
    saved_at: "2026-12-01T10:00:00.000Z",
    visit_kind: "antenatal",
    transcript: "sunita 7 mahine",
    lang: "hinglish",
    noise_level: "low",
    asr_confidence: 0.9,
    fields: [
      { name: "name", value: "Sunita", display: "Sunita", status: "green", corrected: false },
      { name: "village", value: "Rampur", display: "Rampur", status: "green", corrected: false },
      {
        name: "guardian_name",
        value: "Ramesh",
        display: "Ramesh",
        status: "green",
        corrected: false,
      },
      {
        name: "pregnancy_months",
        value: 7,
        display: "7",
        status: "green",
        corrected: false,
      },
    ],
    conditions_active: [],
    open_issues: [],
    corrections: 0,
    readbacks: 0,
    alerts: [],
    duration_ms: null,
    pending: true,
    sync_error: null,
    ...overrides,
  };
}

function patient(overrides: Partial<Patient> = {}): Patient {
  return {
    id: "patient-1",
    worker_id: "worker-1",
    name: "Sunita",
    phonetic_key: "sunita",
    village: "Rampur",
    guardian_name: "Ramesh",
    active_track: "ANC",
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

describe("patient matching", () => {
  it("matches one patient by normalised name, village and guardian", () => {
    const result = matchPatients(
      [patient()],
      { name: "Smt. Sunita", village: "gaon Rampur", guardian_name: "Ramesh" },
    );
    expect(result.kind).toBe("one");
    expect(result.patients[0]?.id).toBe("patient-1");
  });

  it("uses the guardian to choose between two women with the same name and village", () => {
    const result = matchPatients(
      [patient(), patient({ id: "patient-2", guardian_name: "Suresh" })],
      { name: "Sunita", village: "Rampur", guardian_name: "Suresh" },
    );
    expect(result.kind).toBe("one");
    expect(result.patients[0]?.id).toBe("patient-2");
  });

  it("asks instead of guessing when the guardian is not enough", () => {
    const result = matchPatients(
      [patient(), patient({ id: "patient-2", guardian_name: "Suresh" })],
      { name: "Sunita", village: "Rampur" },
    );
    expect(result.kind).toBe("ambiguous");
    expect(result.question).toContain("Sunita");
    expect(result.question).toContain("Rampur");
  });

  it("does not merge a same name in a different village", () => {
    const result = matchPatients([patient()], { name: "Sunita", village: "Sitapur" });
    expect(result.kind).toBe("none");
  });

  it("never merges on a name alone", () => {
    expect(matchPatients([patient()], { name: "Sunita" }).kind).toBe("none");
  });

  it("scopes matches to one worker", () => {
    const other = patient({ id: "patient-2", worker_id: "worker-2" });
    const result = findForInput(
      [other],
      { name: "Sunita", village: "Rampur" },
      "worker-1",
    );
    expect(result.kind).toBe("none");
  });
});

describe("anchors and sparse patients", () => {
  it("computes EDD across a leap year", () => {
    expect(eddFromLmp("2024-01-01")).toBe("2024-10-07");
  });

  it("estimates DOB from baby age", () => {
    expect(dobFromAge("2026-12-01", 10)).toBe("2026-11-21");
  });

  it("does not write null placeholders", () => {
    const created = createPatient(
      { name: "Sunita", village: "Rampur", active_track: "ANC" },
      "worker-1",
      "2026-12-01T10:00:00.000Z",
      "patient-1",
    );
    expect(created).not.toBeNull();
    expect(created).not.toHaveProperty("lmp_date");
    expect(created).not.toHaveProperty("phone");
    expect(created).not.toHaveProperty("dob");
  });

  it("merges a newly spoken anchor and keeps old identity", () => {
    const merged = mergePatient(
      patient(),
      { lmp_date: "2026-03-05", pregnancy_months: 7 },
      "2026-12-08T10:00:00.000Z",
    );
    expect(merged.lmp_date).toBe("2026-03-05");
    expect(merged.edd).toBe("2026-12-10");
    expect(merged.name).toBe("Sunita");
  });

  it("rejects a patient without the name and village needed for identity", () => {
    expect(createPatient({ name: "Sunita" }, "worker-1")).toBeNull();
  });
});

describe("migration and local store", () => {
  it("migrates old records into one patient by identity", () => {
    const older = visit({
      id: "visit-old",
      saved_at: "2026-11-01T10:00:00.000Z",
      fields: [
        { name: "name", value: "Sunita", display: "Sunita", status: "green", corrected: false },
        { name: "village", value: "Rampur", display: "Rampur", status: "green", corrected: false },
        { name: "lmp_date", value: "2026-03-05", display: "5 Mar", status: "green", corrected: false },
      ],
    });
    const newer = visit({ id: "visit-new", saved_at: "2026-12-01T10:00:00.000Z" });

    const migrated = migratePatients([newer, older], "worker-1");

    expect(migrated.patients).toHaveLength(1);
    expect(migrated.patients[0]?.lmp_date).toBe("2026-03-05");
    expect(migrated.byRecord.get("visit-old")).toBe(migrated.patients[0]?.id);
    expect(migrated.byRecord.get("visit-new")).toBe(migrated.patients[0]?.id);
  });

  it("stores and lists only the requested worker's patients", async () => {
    const store = createMemoryPatientStore([patient()]);
    await store.save(patient({ id: "patient-2", worker_id: "worker-2" }));

    expect((await store.all("worker-1")).map((row) => row.id)).toEqual(["patient-1"]);
    expect((await store.all("worker-2")).map((row) => row.id)).toEqual(["patient-2"]);
    await store.remove("patient-1");
    expect(await store.get("patient-1")).toBeUndefined();
  });
});
