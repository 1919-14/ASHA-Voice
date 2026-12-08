/**
 * Wake a sleeping free Space while the worker types her PIN (WF-D3).
 *
 * This is deliberately small: one health request, a short timeout, no retry and
 * no patient data. It runs after the lock screen has rendered, never at module
 * import, and failures are swallowed so they cannot delay PIN entry.
 */

const WAKE_TIMEOUT_MS = 5_000;

export async function wakeServer(timeoutMs: number = WAKE_TIMEOUT_MS): Promise<void> {
  if (typeof fetch !== "function") return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch("/api/health", {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    // A sleeping Space, offline phone or timeout is not a login error.
  } finally {
    clearTimeout(timer);
  }
}
