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
});
