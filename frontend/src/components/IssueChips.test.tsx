import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { OpenIssue } from "../api/types";
import { copyFor } from "../i18n";
import IssueChips, { type IssueChipsProps } from "./IssueChips";

const ISSUE: OpenIssue = {
  code: "fever",
  opened_at: "2026-12-05",
  missing_fields: ["temp_c"],
  status: "open",
};

function renderChips(overrides: Partial<IssueChipsProps> = {}) {
  const handlers = {
    onResolveCondition: vi.fn(),
    onRestoreCondition: vi.fn(),
    onResolveIssue: vi.fn(),
    onRestoreIssue: vi.fn(),
    onSnoozeIssue: vi.fn(),
  };
  render(
    <IssueChips
      conditions={["diabetes"]}
      issues={[ISSUE]}
      lang="hinglish"
      copy={copyFor("hinglish")}
      {...handlers}
      {...overrides}
    />,
  );
  return handlers;
}

describe("issue chips", () => {
  it("labels a chronic condition and an open illness differently", () => {
    renderChips();
    expect(screen.getByText(/Purani bimari/)).toBeInTheDocument();
    expect(screen.getByText("Sugar")).toBeInTheDocument();
    expect(screen.getByText(/Abhi chal rahi/)).toBeInTheDocument();
    expect(screen.getByText("Bukhar")).toBeInTheDocument();
  });

  it("gives every control an accessible name with an icon and a word", () => {
    renderChips();
    const cured = screen.getByRole("button", { name: "Theek ho gaya: Bukhar" });
    const still = screen.getByRole("button", { name: "Abhi bhi hai: Bukhar" });
    expect(cured).toHaveClass("issuebtn", "issuebtn--cured");
    expect(still).toHaveClass("issuebtn", "issuebtn--still");
    expect(cured).toHaveTextContent("✓");
    expect(still).toHaveTextContent("●");
  });

  it("resolves an issue and can undo it", async () => {
    const user = userEvent.setup();
    const handlers = renderChips();

    await user.click(screen.getByRole("button", { name: "Theek ho gaya: Bukhar" }));
    expect(handlers.onResolveIssue).toHaveBeenCalledWith(ISSUE);

    await user.click(screen.getByRole("button", { name: /Wapas/ }));
    expect(handlers.onRestoreIssue).toHaveBeenCalledWith(ISSUE);
  });

  it("keeps an issue active when the worker says it is still there", async () => {
    const user = userEvent.setup();
    const handlers = renderChips();

    await user.click(screen.getByRole("button", { name: "Abhi bhi hai: Bukhar" }));
    expect(handlers.onSnoozeIssue).toHaveBeenCalledWith(ISSUE);
  });

  it("translates the chip and buttons into Hindi", () => {
    renderChips({ lang: "hi", copy: copyFor("hi") });
    expect(screen.getByText(/पुरानी बीमारी/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ठीक हो गया: Bukhar" })).toBeInTheDocument();
  });

  it("keeps the undo visible after the last chip is cured", async () => {
    const user = userEvent.setup();
    const onResolveCondition = vi.fn();
    const { rerender } = render(
      <IssueChips
        conditions={["diabetes"]}
        issues={[]}
        lang="hinglish"
        copy={copyFor("hinglish")}
        onResolveCondition={onResolveCondition}
        onRestoreCondition={vi.fn()}
        onResolveIssue={vi.fn()}
        onRestoreIssue={vi.fn()}
        onSnoozeIssue={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Theek ho gaya: Sugar" }));
    expect(onResolveCondition).toHaveBeenCalledWith("diabetes");

    rerender(
      <IssueChips
        conditions={[]}
        issues={[]}
        lang="hinglish"
        copy={copyFor("hinglish")}
        onResolveCondition={onResolveCondition}
        onRestoreCondition={vi.fn()}
        onResolveIssue={vi.fn()}
        onRestoreIssue={vi.fn()}
        onSnoozeIssue={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: /Wapas/ })).toBeInTheDocument();
  });
});
