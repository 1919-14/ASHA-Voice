import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { copyFor } from "../i18n";
import { initialManualDraft, manualFieldsFor } from "../lib/manualForm";
import ManualForm from "./ManualForm";

const fields = manualFieldsFor("antenatal");
const initial = initialManualDraft(
  [
    {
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
  ],
  [],
);

const base = {
  fields,
  initial,
  lang: "en" as const,
  copy: copyFor("en"),
  onApply: () => undefined,
  onClose: () => undefined,
};

describe("ManualForm", () => {
  it("prefills extracted data and applies typed fields plus symptoms", () => {
    const onApply = vi.fn();
    render(<ManualForm {...base} onApply={onApply} />);

    expect(screen.getByLabelText("Name")).toHaveValue("Sunita");
    expect(screen.getByLabelText("LMP date")).toHaveValue("");

    fireEvent.change(screen.getByLabelText("Weight (kg)"), { target: { value: "55" } });
    fireEvent.click(screen.getByLabelText("Headache"));
    fireEvent.click(screen.getByRole("button", { name: "Use these details" }));

    expect(onApply).toHaveBeenCalledTimes(1);
    const entries = onApply.mock.calls[0]?.[0] as { name: string; value: unknown }[];
    expect(entries.find((entry) => entry.name === "weight_kg")?.value).toBe(55);
    expect(entries.find((entry) => entry.name === "symptoms")?.value).toEqual(["headache"]);
  });

  it("shows an error and does not apply an invalid blood pressure", () => {
    const onApply = vi.fn();
    render(<ManualForm {...base} onApply={onApply} />);

    fireEvent.change(screen.getByLabelText("Blood pressure"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Use these details" }));

    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByText("Check the highlighted fields.")).toBeInTheDocument();
  });

  it("closes without changing the visit", () => {
    const onClose = vi.fn();
    render(<ManualForm {...base} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Back to review" }));
    expect(onClose).toHaveBeenCalled();
  });
});
