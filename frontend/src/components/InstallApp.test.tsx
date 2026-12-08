import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import InstallApp, { APK_URL } from "./InstallApp";

describe("InstallApp", () => {
  it("offers the APK download and browser install guidance", () => {
    render(<InstallApp lang="en" />);
    fireEvent.click(screen.getByRole("button", { name: /Install app/ }));

    const apk = screen.getByRole("link", { name: /Download Android APK/ });
    expect(apk).toHaveAttribute("href", APK_URL);
    expect(apk.getAttribute("href")).toContain("releases/latest/download/asha-voice.apk");
    expect(screen.getByText(/Chrome menu/)).toBeInTheDocument();
    expect(screen.getByText(/debug APK/)).toBeInTheDocument();
  });

  it("closes from the blurred backdrop and restores scrolling", () => {
    render(<InstallApp lang="en" />);
    fireEvent.click(screen.getByRole("button", { name: /Install app/ }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");

    const backdrop = document.querySelector(".install__backdrop");
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop as Element);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");
  });

  it("closes on Escape", () => {
    render(<InstallApp lang="en" />);
    fireEvent.click(screen.getByRole("button", { name: /Install app/ }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
