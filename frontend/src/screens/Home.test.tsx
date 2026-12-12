import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { copyFor } from "../i18n";
import { initialState } from "../state/visitMachine";
import type { CheckTodayItem } from "../lib/checkToday";
import Home from "./Home";

const baseProps = {
  state: initialState({ lang: "en" }),
  copy: copyFor("en"),
  health: "connected" as const,
  online: true,
  micSupported: true,
  onStart: () => undefined,
  onSample: () => undefined,
  onSubmitText: () => undefined,
  onNoise: () => undefined,
};

const check: CheckTodayItem = {
  id: "due-1",
  kind: "due",
  patientId: "patient-1",
  text: "Sunita, Rampur: the ANC visit 2 window has passed. Check her today.",
  action: "Start visit",
};

describe("Home check-today card", () => {
  // The folded choice is remembered, so each test starts unfolded.
  beforeEach(() => window.localStorage.clear());

  it("is hidden when there is nothing to check", () => {
    render(<Home {...baseProps} checkToday={[]} />);
    expect(screen.queryByText("Check today")).not.toBeInTheDocument();
  });

  it("folds into a tab that keeps the count, and unfolds again", () => {
    window.localStorage.clear();
    render(<Home {...baseProps} checkToday={[check]} />);

    fireEvent.click(screen.getByRole("button", { name: /Hide the card/ }));
    expect(screen.queryByText(check.text)).not.toBeInTheDocument();

    const tab = screen.getByRole("button", { name: /Check today · 1/ });
    expect(tab).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(tab);
    expect(screen.getByText(check.text)).toBeInTheDocument();
  });

  it("remembers a folded card for the next load", () => {
    window.localStorage.clear();
    const first = render(<Home {...baseProps} checkToday={[check]} />);
    fireEvent.click(screen.getByRole("button", { name: /Hide the card/ }));
    first.unmount();

    render(<Home {...baseProps} checkToday={[check]} />);
    expect(screen.queryByText(check.text)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Check today · 1/ })).toBeInTheDocument();
  });

  it("leaves the language switch to the account bar", () => {
    render(<Home {...baseProps} />);

    // One switch for the whole app; a second copy here was the bug.
    expect(screen.queryByRole("button", { name: "English" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "हिन्दी" })).not.toBeInTheDocument();
  });

  it("teaches the speaking order and can replay the example", () => {
    const onSample = vi.fn();
    render(<Home {...baseProps} onSample={onSample} />);

    expect(screen.getByText("Say it like this")).toBeInTheDocument();
    // The order is visible as numbered steps, and the example is one sentence
    // that names its fields the way the form does.
    expect(screen.getByText("Known conditions")).toBeInTheDocument();
    expect(screen.getByText(/village Rampur/)).toBeInTheDocument();
    expect(screen.getByText(/twenty-five years old/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Speak this example" }));
    expect(onSample).toHaveBeenCalledWith(copyFor("en").scriptExample);
  });

  it("shows at most the supplied checks and starts the flow", () => {
    const onCheck = vi.fn();
    render(
      <Home
        {...baseProps}
        checkToday={[check]}
        onCheckToday={onCheck}
      />,
    );
    expect(screen.getByText("Check today")).toBeInTheDocument();
    expect(screen.getByText(check.text)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Start visit/ }));
    expect(onCheck).toHaveBeenCalledWith(check);
  });
});
