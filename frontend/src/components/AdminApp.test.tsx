import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import AdminApp from "./AdminApp";
import { clearAdminSession, getAdminToken } from "../lib/admin";

function json(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

const overview = {
  generated_at: "2026-12-08T12:00:00+00:00",
  totals: { accounts: 1, records: 3, active_sessions: 1, events: 4, events_this_week: 4 },
  accounts: [
    {
      id: "user-1",
      email: "asha@example.com",
      created_at: "2026-12-08T09:00:00+00:00",
      record_count: 3,
      last_record_at: "2026-12-08T11:00:00+00:00",
      active_sessions: 1,
      last_session_at: "2026-12-08T10:00:00+00:00",
      last_activity_at: "2026-12-08T11:00:00+00:00",
      recent_events: [
        {
          id: 4,
          kind: "record_saved",
          detail: "One visit record",
          created_at: "2026-12-08T11:00:00+00:00",
        },
      ],
    },
  ],
  recent_events: [
    {
      id: 4,
      owner_id: "user-1",
      email: "asha@example.com",
      kind: "record_saved",
      detail: "One visit record",
      created_at: "2026-12-08T11:00:00+00:00",
    },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
  clearAdminSession();
});

describe("AdminApp", () => {
  it("signs in and renders accounts and activity metadata", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/admin/login")) {
        return json({ token: "admin-token", email: "owner@example.com" });
      }
      return json(overview);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<AdminApp />);

    expect(screen.getByRole("heading", { name: "Admin sign in" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Admin email"), {
      target: { value: "owner@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "admin-secret-123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Admin sign in" }));

    expect(await screen.findByRole("heading", { name: "Accounts & activity" })).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "asha@example.com" }),
    ).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getAllByText("Visit saved").length).toBeGreaterThan(0);
    expect(getAdminToken()).toBe("admin-token");
    expect(screen.getByText(/transcript, patient ka naam, RCH ID ya location nahi/)).toBeInTheDocument();
  });

  it("shows a wrong-password error without saving a session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => json({ detail: "Admin email or password is incorrect" }, 401)),
    );
    render(<AdminApp />);

    fireEvent.change(screen.getByLabelText("Admin email"), {
      target: { value: "owner@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "wrong" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Admin sign in" }));

    expect(await screen.findByText("Admin email ya password galat hai.")).toBeInTheDocument();
    expect(getAdminToken()).toBeNull();
  });
});
