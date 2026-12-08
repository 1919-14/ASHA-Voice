import { afterEach, describe, expect, it, vi } from "vitest";

import { wakeServer } from "./wake";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("wakeServer", () => {
  it("pings only the health endpoint with a no-store request", async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await wakeServer(1000);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/health",
      expect.objectContaining({ method: "GET", cache: "no-store" }),
    );
  });

  it("swallows a network failure so login is never blocked", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    await expect(wakeServer(1000)).resolves.toBeUndefined();
  });

  it("aborts a slow ping at the timeout without throwing", async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const pending = wakeServer(5000);
    await vi.advanceTimersByTimeAsync(5000);
    await expect(pending).resolves.toBeUndefined();
    expect(signal?.aborted).toBe(true);
  });
});
