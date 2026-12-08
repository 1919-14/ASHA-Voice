import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { VisitRecord } from "../api/types";
import type { Patient } from "../lib/patients";
import DueSoon from "./DueSoon";

const patient: Patient = {
  id: "patient-1",
  worker_id: "worker-1",
  name: "Sunita",
  phonetic_key: "sunita",
  village: "Rampur",
  active_track: "ANC",
  lmp_date: "2026-09-01",
  created_at: "2026-09-01T10:00:00.000Z",
  updated_at: "2026-09-01T10:00:00.000Z",
};

const record: VisitRecord = {
  id: "visit-1",
  saved_at: "2026-11-20T10:00:00.000Z",
  visit_kind: "antenatal",
  transcript: "sunita",
  lang: "hinglish",
  noise_level: "low",
  asr_confidence: 0.9,
  fields: [
    { name: "name", value: "Sunita", display: "Sunita", status: "green", corrected: false },
    { name: "village", value: "Rampur", display: "Rampur", status: "green", corrected: false },
  ],
  conditions_active: [],
  open_issues: [],
  corrections: 0,
  readbacks: 0,
  alerts: [],
  duration_ms: null,
  pending: false,
  sync_error: null,
};

describe("DueSoon", () => {
  it("shows the next window and starts that patient's visit", () => {
    const onStart = vi.fn();
    render(
      <DueSoon
        patients={[patient]}
        records={[record]}
        lang="hinglish"
        onStartVisit={onStart}
        today="2026-11-20"
      />,
    );

    expect(screen.getByRole("heading", { name: /due soon/i })).toBeInTheDocument();
    expect(screen.getByText("Sunita")).toBeInTheDocument();
    expect(screen.getByText(/24 Nov – 22 Dec/)).toBeInTheDocument();
    expect(screen.getByText(/Demo schedule/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Visit shuru karein" }));
    expect(onStart).toHaveBeenCalledWith("patient-1");
  });

  it("shows an overdue window in its own group", () => {
    render(
      <DueSoon
        patients={[{ ...patient, lmp_date: "2026-06-01" }]}
        records={[]}
        lang="en"
        onStartVisit={() => undefined}
        today="2026-12-08"
      />,
    );
    expect(screen.getByText("Overdue")).toBeInTheDocument();
  });

  it("does not guess a schedule without an anchor", () => {
    const sparse = { ...patient };
    delete sparse.lmp_date;
    render(
      <DueSoon
        patients={[sparse]}
        records={[]}
        lang="en"
        onStartVisit={() => undefined}
        today="2026-12-08"
      />,
    );
    expect(screen.getByText(/No LMP\/DOB anchor/)).toBeInTheDocument();
  });

  it("shows a first-visit empty state when nobody is stored", () => {
    render(
      <DueSoon
        patients={[]}
        records={[]}
        lang="en"
        onStartVisit={() => undefined}
        today="2026-12-08"
      />,
    );
    expect(screen.getByText(/No local patients yet/)).toBeInTheDocument();
  });
});
