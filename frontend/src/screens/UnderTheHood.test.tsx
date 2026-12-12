import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ExtractResponse } from "../api/types";
import UnderTheHood from "./UnderTheHood";

const RESPONSE: ExtractResponse = {
  normalized_transcript: "sunita ka bp 110/70 sugar 98",
  fields: [],
  readback_plan: [],
  danger_alerts: [],
  meta: {
    visit_kind: "anc",
    readback_cap: 3,
    thresholds: { green: 0.8, amber: 0.6 },
    engine: "rules+gliner",
    tiers_used: ["rules", "gliner"],
    gliner_status: "ok",
    trace: [
      {
        stage: "rules",
        ms: 1.6,
        summary: "5 fields from the pattern tables",
        output: { bp: { sys: 110, dia: 70 } },
      },
      {
        stage: "gliner",
        method: "POST",
        url: "https://vssksn-asha-voice-gliner.hf.space/extract",
        http_status: 200,
        ms: 438,
        summary: "1 proposals · 0 conflicts · added nothing",
        output: { condition: [] },
      },
    ],
  },
};

describe("Under the hood", () => {
  it("shows the pipeline at overview first and gains detail as it zooms", () => {
    render(<UnderTheHood initialText="hello" onRun={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Under the hood" })).toBeInTheDocument();
    expect(screen.getByText("Extraction tiers")).toBeInTheDocument();
    expect(screen.getByText(/Overview/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByText(/Detail/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByText(/Deep/)).toBeInTheDocument();
  });

  it("runs the input and shows the real calls, with the GLiNER URL and payloads", async () => {
    const onRun = vi.fn().mockResolvedValue(RESPONSE);
    render(<UnderTheHood initialText="sunita ka bp 110/70" onRun={onRun} />);

    fireEvent.click(screen.getByRole("button", { name: "Run" }));

    await waitFor(() =>
      expect(screen.getByText("https://vssksn-asha-voice-gliner.hf.space/extract")).toBeInTheDocument(),
    );
    expect(onRun).toHaveBeenCalledWith("sunita ka bp 110/70");
    expect(screen.getByText(/HTTP 200/)).toBeInTheDocument();
    expect(screen.getByText(/438 ms/)).toBeInTheDocument();
    expect(screen.getByText(/1 proposals/)).toBeInTheDocument();
    // The node that actually fired is marked.
    expect(document.querySelector('[data-node="gliner"]')?.className).toContain(
      "uth__node--active",
    );
  });
});
