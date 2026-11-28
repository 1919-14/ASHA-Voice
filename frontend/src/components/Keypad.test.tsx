import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import Keypad from "./Keypad";

function setup(field = "bp", initial = "") {
  let value = initial;
  const onChange = vi.fn((next: string) => {
    value = next;
  });
  const onSubmit = vi.fn();
  const view = render(
    <Keypad
      field={field}
      value={initial}
      onChange={onChange}
      onSubmit={onSubmit}
      submitLabel="Done"
      backLabel="Back"
    />,
  );
  const rerender = (next: string) => {
    value = next;
    view.rerender(
      <Keypad
        field={field}
        value={value}
        onChange={onChange}
        onSubmit={onSubmit}
        submitLabel="Done"
        backLabel="Back"
      />,
    );
  };
  return { onChange, onSubmit, rerender, getValue: () => value };
}

describe("Keypad", () => {
  it("shows the current buffer", () => {
    setup("bp", "150/100");
    expect(screen.getByText("150/100")).toBeInTheDocument();
  });

  it("reports each key press as a new buffer", async () => {
    const user = userEvent.setup();
    const { onChange, getValue, rerender } = setup("bp");

    await user.click(screen.getByRole("button", { name: "1" }));
    expect(getValue()).toBe("1");
    rerender(getValue());

    await user.click(screen.getByRole("button", { name: "5" }));
    expect(getValue()).toBe("15");
    onChange.mockClear();
  });

  it("disables submit until the buffer parses", () => {
    setup("bp", "150");
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
  });

  it("enables submit for a complete blood pressure", () => {
    setup("bp", "150/100");
    expect(screen.getByRole("button", { name: "Done" })).toBeEnabled();
  });

  it("submits the raw buffer", async () => {
    const user = userEvent.setup();
    const { onSubmit } = setup("bp", "150/100");

    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(onSubmit).toHaveBeenCalledWith("150/100");
  });

  it("offers a delete key", async () => {
    const user = userEvent.setup();
    const { getValue, rerender } = setup("bp", "150");

    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(getValue()).toBe("15");
    rerender(getValue());
    expect(screen.getByText("15")).toBeInTheDocument();
  });

  it("shows a back control only when asked", () => {
    const { unmount } = render(
      <Keypad
        field="bp"
        value="150/100"
        onChange={() => undefined}
        onSubmit={() => undefined}
        submitLabel="Done"
        backLabel="Back"
      />,
    );
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    unmount();

    render(
      <Keypad
        field="bp"
        value="150/100"
        onChange={() => undefined}
        onSubmit={() => undefined}
        onBack={() => undefined}
        submitLabel="Done"
        backLabel="Back"
      />,
    );
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
  });
});
