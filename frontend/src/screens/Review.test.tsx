import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { isoToday, type NameCheck } from "../api/types";
import { copyFor } from "../i18n";
import { addDays } from "../lib/dates";
import { initialState, type FieldState, type VisitState } from "../state/visitMachine";
import Review from "./Review";

const copy = copyFor("hinglish");
const TODAY = isoToday();

function dateInput(): HTMLElement {
  return screen.getByLabelText(copy.nextSurveyLabel, { selector: "input" });
}

function reviewState(fields: FieldState[] = []): VisitState {
  return { ...initialState({ lang: "hinglish" }), phase: "review", fields };
}

function nextVisitField(value: string): FieldState {
  return {
    field: {
      name: "next_visit",
      value,
      display: value,
      confidence: 1,
      status: "green",
      reasons: [],
      needs_readback: false,
    },
    status: "green",
    value,
    display: value,
    resolved: true,
    corrected: false,
  };
}

function renderReview(
  state: VisitState,
  onSetNextVisit: (date: string | null) => void,
  onSaveField: (name: string, value: unknown, display: string) => void = () => undefined,
) {
  return render(
    <Review
      state={state}
      copy={copy}
      onContinue={() => undefined}
      onCancel={() => undefined}
      onSaveField={onSaveField}
      onSetNextVisit={onSetNextVisit}
      onSetLocation={() => undefined}
      onRetry={() => undefined}
      onResolveCondition={() => undefined}
      onRestoreCondition={() => undefined}
      onResolveIssue={() => undefined}
      onRestoreIssue={() => undefined}
      onSnoozeIssue={() => undefined}
    />,
  );
}

describe("Review next survey date", () => {
  it("saves a date picked during the review", async () => {
    const user = userEvent.setup();
    const onSetNextVisit = vi.fn();
    renderReview(reviewState(), onSetNextVisit);

    const future = addDays(TODAY, 14);
    fireEvent.change(dateInput(), {
      target: { value: future },
    });
    await user.click(screen.getByRole("button", { name: copy.nextSurveySave }));

    expect(onSetNextVisit).toHaveBeenCalledWith(future);
  });

  it("rejects a past date instead of storing a deadline that already passed", async () => {
    const user = userEvent.setup();
    const onSetNextVisit = vi.fn();
    renderReview(reviewState(), onSetNextVisit);

    fireEvent.change(dateInput(), {
      target: { value: addDays(TODAY, -1) },
    });
    await user.click(screen.getByRole("button", { name: copy.nextSurveySave }));

    expect(onSetNextVisit).not.toHaveBeenCalled();
    expect(screen.getByText(copy.nextSurveyInvalid)).toBeInTheDocument();
  });

  it("shows a captured date and clears it on request", async () => {
    const user = userEvent.setup();
    const onSetNextVisit = vi.fn();
    const future = addDays(TODAY, 10);
    renderReview(reviewState([nextVisitField(future)]), onSetNextVisit);

    expect(dateInput()).toHaveValue(future);

    await user.click(screen.getByRole("button", { name: copy.nextSurveyClear }));

    expect(onSetNextVisit).toHaveBeenCalledWith(null);
  });

  it("says no date is set when the visit has no deadline", () => {
    renderReview(reviewState(), () => undefined);

    expect(screen.getByText(copy.nextSurveyNone)).toBeInTheDocument();
  });

  it("opens the full form, prefills extracted values and writes a typed field", () => {
    const onSaveField = vi.fn();
    const state = reviewState([
      {
        ...nextVisitField(addDays(TODAY, 7)),
        field: {
          name: "name",
          value: "Sunita",
          display: "Sunita",
          confidence: 0.9,
          status: "green",
          reasons: [],
          needs_readback: false,
        },
        value: "Sunita",
        display: "Sunita",
      },
    ]);
    renderReview(state, () => undefined, onSaveField);

    fireEvent.click(screen.getByRole("button", { name: copy.manualFormOpen }));
    expect(screen.getByRole("heading", { name: copy.manualFormTitle })).toBeInTheDocument();
    expect(screen.getByLabelText("Naam")).toHaveValue("Sunita");

    fireEvent.change(screen.getByLabelText("Vajan (kg)"), { target: { value: "55" } });
    fireEvent.click(screen.getByRole("button", { name: copy.manualFormApply }));

    expect(onSaveField).toHaveBeenCalledWith("weight_kg", 55, "55");
  });
});

describe("Review engine chip", () => {
  it.each([
    ["rules", "Rules"],
    ["rules+llm", "Rules + AI"],
    ["rules+gliner", "Rules + Semantic"],
    ["rules+gliner+llm", "Rules + AI + Semantic"],
  ])("labels %s as %s", (engine, label) => {
    renderReview({ ...reviewState(), engine }, () => undefined);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

function renderNameCheck(
  nameCheck: NameCheck,
  onPickName: (value: string) => void = () => undefined,
) {
  return render(
    <Review
      state={reviewState()}
      copy={copy}
      nameCheck={nameCheck}
      onPickName={onPickName}
      onDismissNameCheck={() => undefined}
      onContinue={() => undefined}
      onCancel={() => undefined}
      onSaveField={() => undefined}
      onSetNextVisit={() => undefined}
      onSetLocation={() => undefined}
      onRetry={() => undefined}
      onResolveCondition={() => undefined}
      onRestoreCondition={() => undefined}
      onResolveIssue={() => undefined}
      onRestoreIssue={() => undefined}
      onSnoozeIssue={() => undefined}
    />,
  );
}

describe("Review name check", () => {
  it("shows both names and stores the one the worker picks", async () => {
    const user = userEvent.setup();
    const onPickName = vi.fn();
    renderNameCheck(
      { browser_name: "Ram Shukla", whisper_name: "Rahul", agree: false },
      onPickName,
    );

    expect(screen.getByText("Ram Shukla", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText("Rahul", { selector: "strong" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Rahul" }));
    expect(onPickName).toHaveBeenCalledWith("Rahul");
  });

  it("asks nothing when the two engines agree", () => {
    renderNameCheck({ browser_name: "Ram", whisper_name: "Ram", agree: true });
    expect(screen.queryByText("Dono awaaz ne alag naam suna")).not.toBeInTheDocument();
  });
});
