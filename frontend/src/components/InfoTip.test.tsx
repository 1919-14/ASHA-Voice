import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import InfoTip from "./InfoTip";

describe("InfoTip", () => {
  it("explains the label on hover and hides it again", () => {
    render(<InfoTip label="About this date" text="This is the explanation." />);
    const button = screen.getByRole("button", { name: "About this date" });

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.mouseEnter(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("This is the explanation.");
    expect(button).toHaveAttribute("aria-expanded", "true");
    fireEvent.mouseLeave(button);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("opens on tap for touch and keyboard users", () => {
    render(<InfoTip label="About this date" text="Tap explanation." />);
    const button = screen.getByRole("button", { name: "About this date" });

    fireEvent.click(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Tap explanation.");
    fireEvent.click(button);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
