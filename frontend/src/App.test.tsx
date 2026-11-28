import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "./App";

function mockHealth(ok: boolean): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      if (!ok) {
        return Promise.reject(new Error("network down"));
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ status: "ok", version: "0.1.0" }),
      });
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("App skeleton", () => {
  it("always shows the demo banner", async () => {
    mockHealth(true);
    render(<App />);

    expect(screen.getByText("Demo only. Not medical advice.")).toBeInTheDocument();
    // Settle the health request so the state update lands inside the test.
    await screen.findByText("Server connected");
  });

  it("shows the title and a disabled mic button", async () => {
    mockHealth(true);
    render(<App />);

    expect(screen.getByRole("heading", { level: 1, name: "ASHA-Voice" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Bolo \/ Speak/ })).toBeDisabled();
    await screen.findByText("Server connected");
  });

  it("reports the server as connected when health succeeds", async () => {
    mockHealth(true);
    render(<App />);

    expect(await screen.findByText("Server connected")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("/api/health", expect.anything());
  });

  it("reports the server as unreachable when health fails", async () => {
    mockHealth(false);
    render(<App />);

    expect(await screen.findByText("Server not reachable")).toBeInTheDocument();
  });
});
