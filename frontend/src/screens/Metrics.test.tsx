import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { QualityResponse } from "../api/types";
import { copyFor } from "../i18n";
import Metrics from "./Metrics";

const session = {
  records: 0,
  fields: 0,
  autoAccepted: 0,
  readback: 0,
  corrections: 0,
  medianSeconds: null,
};

const quality: QualityResponse = {
  audits: 100,
  audit_errors: 5,
  estimated_error_rate: 0.05,
  wilson_low: 0.021,
  wilson_high: 0.111,
  sample_size: 100,
  recent_sample_size: 40,
  drift: false,
};

function renderMetrics(value: QualityResponse | null) {
  return render(
    <Metrics
      session={session}
      server={null}
      serverError={false}
      quality={value}
      learned={2}
      onForgetLearning={() => undefined}
      sharing={false}
      onToggleSharing={() => undefined}
      copy={copyFor("en")}
      onRefresh={() => undefined}
    />,
  );
}

describe("quality card", () => {
  it("shows the estimate, its interval and the sample", () => {
    renderMetrics(quality);
    expect(screen.getByText("5.0%")).toBeInTheDocument();
    expect(screen.getByText("2.1–11.1%")).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
  });

  it("says so when nothing has been audited", () => {
    renderMetrics(null);
    expect(screen.getByText(/No audits yet/i)).toBeInTheDocument();
  });

  it("warns when recent audits drifted", () => {
    renderMetrics({ ...quality, drift: true });
    expect(screen.getByText(/more errors than before/i)).toBeInTheDocument();
  });
});
