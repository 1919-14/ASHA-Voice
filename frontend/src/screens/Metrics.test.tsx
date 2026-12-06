import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import type { FedLexicon, QualityResponse } from "../api/types";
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

function renderMetrics(value: QualityResponse | null, fed: FedLexicon | null = null) {
  return render(
    <Metrics
      session={session}
      server={null}
      serverError={false}
      quality={value}
      fed={fed}
      fedError={false}
      learned={2}
      onForgetLearning={() => undefined}
      sharing={false}
      onToggleSharing={() => undefined}
      copy={copyFor("en")}
      onRefresh={() => undefined}
    />,
  );
}

const fed: FedLexicon = {
  entries: [{ key: "bp", kind: "field", devices: 3, count: 7 }],
  devices: 3,
  threshold: 3,
  note: "Simulated federated analytics: noisy local counts, no secure aggregation.",
};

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

describe("system transparency", () => {
  it("opens a labelled dialog and closes with Escape", async () => {
    const user = userEvent.setup();
    renderMetrics(quality);

    await user.click(screen.getByRole("button", { name: "Open system transparency" }));
    const dialog = screen.getByRole("dialog", { name: "Full system transparency" });
    expect(within(dialog).getByText("What leaves this device")).toBeInTheDocument();
    expect(within(dialog).getByText(/not federated learning/i)).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows only aggregate federated keys", async () => {
    const user = userEvent.setup();
    renderMetrics(quality, fed);

    await user.click(screen.getByRole("button", { name: "Open system transparency" }));
    const dialog = screen.getByRole("dialog", { name: "Full system transparency" });
    expect(within(dialog).getByText("bp")).toBeInTheDocument();
    expect(within(dialog).getByText("3 · 7")).toBeInTheDocument();
  });

  it("explains an empty federation instead of showing a blank area", async () => {
    const user = userEvent.setup();
    renderMetrics(quality);

    await user.click(screen.getByRole("button", { name: "Open system transparency" }));
    expect(screen.getByText(/No key has reached 3 devices yet/i)).toBeInTheDocument();
  });
});
