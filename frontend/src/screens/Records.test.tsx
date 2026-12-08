import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { VisitRecord } from "../api/types";
import { copyFor } from "../i18n";
import Records from "./Records";

const record: VisitRecord = {
  id: "visit-1",
  saved_at: "2026-12-08T10:00:00.000Z",
  visit_kind: "antenatal",
  transcript: "Sunita Rampur bp 150/100 sar dard",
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

const props = {
  records: [record],
  copy: copyFor("hinglish"),
  syncState: "idle" as const,
  onSyncNow: () => undefined,
  onRefresh: () => undefined,
  onEdit: () => undefined,
};

describe("Records", () => {
  it("opens the record requested by a Home follow-up card", () => {
    render(<Records {...props} initialOpenId="visit-1" />);
    expect(screen.getByText(record.transcript)).toBeInTheDocument();
  });

  it("does not open a record when no id is requested", () => {
    render(<Records {...props} initialOpenId={null} />);
    expect(screen.queryByText(record.transcript)).not.toBeInTheDocument();
  });
});
