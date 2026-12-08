import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { DangerAlert } from "../api/types";
import { copyFor } from "../i18n";
import { initialState, type VisitState } from "../state/visitMachine";
import DangerScreen from "./DangerScreen";

const duplicateMessage = "Khatre ka sanket ho sakta hai. Kripya protocol ke anusaar refer karne par vichar karein.";

function alert(overrides: Partial<DangerAlert> = {}): DangerAlert {
  return {
    rule_id: "rule-1",
    message_hinglish: duplicateMessage,
    message_en: "Possible danger sign. Please consider referral as per protocol.",
    matched_fields: ["bp"],
    reviewed_by_clinician: false,
    ...overrides,
  };
}

function stateWith(alerts: DangerAlert[]): VisitState {
  return {
    ...initialState({ lang: "hinglish" }),
    phase: "danger",
    alerts,
  };
}

describe("DangerScreen", () => {
  it("prints one shared message once even when several rules match", () => {
    const alerts = [
      alert({ rule_id: "preg_high_bp_headache", matched_fields: ["bp", "symptoms"] }),
      alert({ rule_id: "anc_high_bp" }),
      alert({ rule_id: "anc_severe_headache", matched_fields: ["symptoms"] }),
    ];
    render(
      <DangerScreen
        state={stateWith(alerts)}
        copy={copyFor("hinglish")}
        onContinue={() => undefined}
      />,
    );

    expect(screen.getAllByText(duplicateMessage)).toHaveLength(1);
    expect(screen.getByText("This assists and does not diagnose.")).toBeInTheDocument();
  });

  it("shows a 108 referral action for an emergency alert", () => {
    render(
      <DangerScreen
        state={stateWith([alert()])}
        copy={copyFor("en")}
        onContinue={() => undefined}
      />,
    );

    expect(screen.getByText("Referral")).toBeInTheDocument();
    const call = screen.getByRole("link", { name: "Call 108" });
    expect(call).toHaveAttribute("href", "tel:108");
  });

  it("does not turn a note-only rule into a 108 emergency", () => {
    render(
      <DangerScreen
        state={stateWith([
          alert({ rule_id: "hbnc_low_birth_weight", severity: "note", matched_fields: ["baby_weight_kg"] }),
        ])}
        copy={copyFor("en")}
        onContinue={() => undefined}
      />,
    );

    expect(screen.queryByRole("link", { name: "Call 108" })).not.toBeInTheDocument();
    expect(screen.getByText(duplicateMessage)).toBeInTheDocument();
  });

  it("keeps distinct danger messages and continues", () => {
    const onContinue = vi.fn();
    render(
      <DangerScreen
        state={stateWith([
          alert({ rule_id: "a", message_hinglish: "Message A" }),
          alert({ rule_id: "b", message_hinglish: "Message B" }),
        ])}
        copy={copyFor("hinglish")}
        onContinue={onContinue}
      />,
    );

    expect(screen.getByText("Message A")).toBeInTheDocument();
    expect(screen.getByText("Message B")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Aage badhein" }));
    expect(onContinue).toHaveBeenCalled();
  });
});
