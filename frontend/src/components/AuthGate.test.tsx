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

  it("shows the recovery code once after sign-up", async () => {
    const user = { id: "user-2", email: "new@example.com", created_at: "2026-12-08" };
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) =>
        String(input).includes("/api/auth/me")
          ? json(user)
          : json({ token: "token-2", user, recovery_code: "ABCD-EFGH" }),
      ),
    );
    render(
      <AuthGate>
        <div>APP CONTENT</div>
      </AuthGate>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "New account" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "secret123" },
    });
    fireEvent.change(screen.getByLabelText("Password dobara"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Account banayein" }));

    expect(await screen.findByText("ABCD-EFGH")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Recovery code sambhal/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Samajh gaya/ }));
    expect(await screen.findByText("APP CONTENT")).toBeInTheDocument();
  });

  it("resets the password with a recovery code and gives a new code", async () => {
    const user = { id: "user-1", email: "asha@example.com", created_at: "2026-12-08" };
    vi.stubGlobal(
      "fetch",
      vi.fn(() => json({ user, recovery_code: "WXYZ-2345" })),
    );
    render(
      <AuthGate>
        <div>APP CONTENT</div>
      </AuthGate>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Password bhool gaye?" }));
    expect(
      screen.getByRole("heading", { name: "Password reset karein" }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "asha@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Recovery code"), {
      target: { value: "abcd-efgh" },
    });
    fireEvent.change(screen.getByLabelText("Naya password"), {
      target: { value: "new-secret-1" },
    });
    fireEvent.change(screen.getByLabelText("Naya password dobara"), {
      target: { value: "new-secret-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Password badlein" }));

    expect(await screen.findByText(/Password badal gaya/)).toBeInTheDocument();
    expect(screen.getByText("WXYZ-2345")).toBeInTheDocument();
    // The reset does not sign in by itself; the worker signs in with the new password.
    expect(getToken()).toBeNull();
    expect(screen.queryByText("APP CONTENT")).not.toBeInTheDocument();
  });

  it("shows the reset error for a wrong code", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json({ detail: "bad code" }, 401)));
    render(
      <AuthGate>
        <div>APP CONTENT</div>
      </AuthGate>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Password bhool gaye?" }));
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "asha@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Recovery code"), {
      target: { value: "AAAA-BBBB" },
    });
    fireEvent.change(screen.getByLabelText("Naya password"), {
      target: { value: "new-secret-1" },
    });
    fireEvent.change(screen.getByLabelText("Naya password dobara"), {
      target: { value: "new-secret-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Password badlein" }));

    expect(await screen.findByText(/Email ya recovery code galat hai/)).toBeInTheDocument();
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
