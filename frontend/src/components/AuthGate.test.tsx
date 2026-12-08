import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import AuthGate from "./AuthGate";
import { getToken, saveSession } from "../lib/auth";

function json(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("AuthGate", () => {
  it("signs in and stores the server session", async () => {
    const user = { id: "user-1", email: "asha@example.com", created_at: "2026-12-08" };
    const fetchMock = vi.fn((input: RequestInfo | URL) =>
      String(input).includes("/api/auth/me")
        ? json(user)
        : json({ token: "token-123", user }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <AuthGate>
        <div>APP CONTENT</div>
      </AuthGate>,
    );

    expect(screen.getByRole("tab", { name: "Log in" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: "New account" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "asha@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("APP CONTENT")).toBeInTheDocument();
    expect(getToken()).toBe("token-123");
    expect(await screen.findByText("asha@example.com")).toBeInTheDocument();
  });

  it("shows the server error without opening the app", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json({ detail: "bad" }, 401)));
    render(
      <AuthGate>
        <div>APP CONTENT</div>
      </AuthGate>,
    );

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "asha@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "wrong" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText(/Email ya password galat hai/)).toBeInTheDocument();
    expect(screen.queryByText("APP CONTENT")).not.toBeInTheDocument();
  });

  it("lets the worker choose the login and install language", () => {
    render(
      <AuthGate>
        <div>APP CONTENT</div>
      </AuthGate>,
    );

    expect(screen.getByRole("heading", { name: "Email se log in" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "हिंदी" }));

    expect(screen.getByRole("heading", { name: "ईमेल से लॉग इन करें" })).toBeInTheDocument();
    expect(localStorage.getItem("asha-voice-lang")).toBe("hi");

    fireEvent.click(screen.getByRole("button", { name: "ऐप इंस्टॉल" }));
    expect(screen.getByRole("dialog", { name: "ASHA-Voice ऐप" })).toBeInTheDocument();
  });

  it("keeps a cached session usable when /me is unavailable", async () => {
    saveSession({
      token: "cached",
      user: { id: "user-1", email: "asha@example.com", created_at: "2026-12-08" },
    });
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    render(
      <AuthGate>
        <div>APP CONTENT</div>
      </AuthGate>,
    );

    expect(screen.getByText("APP CONTENT")).toBeInTheDocument();
    expect(getToken()).toBe("cached");
    await waitFor(() => expect(screen.getByText("asha@example.com")).toBeInTheDocument());
  });
});
