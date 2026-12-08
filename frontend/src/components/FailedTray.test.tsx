import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { FailedNote } from "../lib/db";
import FailedTray from "./FailedTray";

const note: FailedNote = {
  id: "failed-1",
  worker_id: "worker-1",
  created_at: "2026-12-08T10:00:00+00:00",
  transcript: "Sunita ka BP 150/100\nkal PHC jaana hai",
  alternatives: [],
  lang: "hinglish",
  noise_level: "low",
  asr_confidence: 0.8,
  review_status: "needs_review",
  attempts: 1,
};

describe("FailedTray", () => {
  it("shows the exact raw note with retry and delete actions", async () => {
    const onRetry = vi.fn();
    const onDelete = vi.fn();
    const user = userEvent.setup();

    render(<FailedTray notes={[note]} onRetry={onRetry} onDelete={onDelete} />);

    expect(screen.getByText("Notes needing review")).toBeInTheDocument();
    expect(screen.getByText(/Sunita ka BP 150\/100/)).toBeInTheDocument();
    expect(screen.getByText("Needs review")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry extraction" }));
    await user.click(screen.getByRole("button", { name: "Delete note" }));

    expect(onRetry).toHaveBeenCalledWith(note);
    expect(onDelete).toHaveBeenCalledWith(note);
  });

  it("renders nothing when the tray is empty", () => {
    const { container } = render(
      <FailedTray notes={[]} onRetry={() => undefined} onDelete={() => undefined} />,
    );
    expect(container.firstChild).toBeNull();
  });
});
