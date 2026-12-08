/**
 * Server account session. The token is a real Bearer session issued by FastAPI;
 * it is not the local 4-digit PIN. Stored in localStorage so an offline reload
 * can still open the cached app.
 */

export interface Account {
  id: string;
  email: string;
  created_at: string;
}

interface AuthPayload {
  token: string;
  user: Account;
}

const TOKEN_KEY = "asha-voice-session-token";
const ACCOUNT_KEY = "asha-voice-account";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getAccount(): Account | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    return raw ? (JSON.parse(raw) as Account) : null;
  } catch {
    return null;
  }
}

export function saveSession(payload: AuthPayload): void {
  localStorage.setItem(TOKEN_KEY, payload.token);
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(payload.user));
}

export function clearSession(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    // Storage refusal means this tab cannot stay signed in.
  }
}

export function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
