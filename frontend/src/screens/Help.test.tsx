import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Help from "./Help";

const DEVANAGARI = /[\u0900-\u097F]/;

describe("Help", () => {
  it("shows one card per step, each with its screenshot", () => {
    const { container } = render(<Help lang="hinglish" />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Kaise chalayein");
    expect(container.querySelectorAll(".helpstep")).toHaveLength(7);
    expect(container.querySelectorAll(".helpstep__shot img")).toHaveLength(7);
  });

  it("draws a numbered marker for every point beside it", () => {
    const { container } = render(<Help lang="hinglish" />);

    const steps = [...container.querySelectorAll(".helpstep")];
    const markers = container.querySelectorAll(".helpstep__marker");
    expect(markers).toHaveLength(16);

    for (const step of steps) {
      const points = [...step.querySelectorAll(".helpstep__points li")];
      const numbers = points.map((point) => point.querySelector(".helpstep__num")?.textContent);
      const drawn = [...step.querySelectorAll(".helpstep__marker")].map((marker) => marker.textContent);
      expect(numbers).toEqual(drawn);
    }
  });

  it("offers a support number that dials, and keeps medical advice separate", () => {
    render(<Help lang="hinglish" />);

    const call = screen.getByRole("link", { name: /8962211661/ });
    expect(call).toHaveAttribute("href", "tel:+918962211661");
    expect(call).toHaveTextContent("8962211661");
    expect(screen.getByText(/108/)).toBeInTheDocument();
  });

  it("has a Hindi version, not English behind Devanagari labels", () => {
    const { container } = render(<Help lang="hi" />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("कैसे चलाएँ");
    const titles = [...container.querySelectorAll(".helpstep__title")].map((el) => el.textContent ?? "");
    expect(titles).toHaveLength(7);
    for (const title of titles) expect(title).toMatch(DEVANAGARI);
  });
});
