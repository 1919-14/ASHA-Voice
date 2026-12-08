import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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
  onLang: () => undefined,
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
  it("is hidden when there is nothing to check", () => {
    render(<Home {...baseProps} checkToday={[]} />);
    expect(screen.queryByText("Check today")).not.toBeInTheDocument();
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
