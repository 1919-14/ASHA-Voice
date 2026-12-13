/** Admin login and read-only overview. Uses its own Bearer token. */

import { API_BASE, ApiError } from "./client";

export interface AdminEvent {
  id: number;
  kind: string;
  detail: string;
  created_at: string;
}

export interface AdminRecentEvent extends AdminEvent {
  owner_id: string;
  email: string | null;
}

export interface AdminAccount {
  id: string;
  email: string;
  created_at: string;
  record_count: number;
  last_record_at: string | null;
  active_sessions: number;
  last_session_at: string | null;
  last_activity_at: string | null;
  recent_events: AdminEvent[];
}

export interface AdminTotals {
  accounts: number;
  records: number;
  active_sessions: number;
  events: number;
  events_this_week: number;
}

export interface AdminOverview {
  generated_at: string;
  totals: AdminTotals;
  accounts: AdminAccount[];
  recent_events: AdminRecentEvent[];
}

export interface AdminSession {
  token: string;
  email: string;
}

async function adminRequest<T>(
  path: string,
  init: RequestInit,
  token?: string,
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    throw new ApiError(`Request to ${path} failed with ${response.status}`, response.status);
  }
  return (await response.json()) as T;
}

export function loginAdmin(email: string, password: string): Promise<AdminSession> {
  return adminRequest<AdminSession>("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

export function fetchAdminOverview(token: string): Promise<AdminOverview> {
  return adminRequest<AdminOverview>("/api/admin/overview", { method: "GET" }, token);
}

export function logoutAdmin(token: string): Promise<{ ok: boolean }> {
  return adminRequest<{ ok: boolean }>("/api/admin/logout", { method: "POST" }, token);
}

/** Unlock a worker account that lost its password. Ends that account's sessions. */
export function setAdminPassword(
  token: string,
  accountId: string,
  password: string,
): Promise<{ id: string; updated: boolean }> {
  return adminRequest<{ id: string; updated: boolean }>(
    `/api/admin/accounts/${encodeURIComponent(accountId)}/password`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    },
    token,
  );
}
