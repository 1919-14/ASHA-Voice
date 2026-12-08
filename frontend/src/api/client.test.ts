import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  USE_MOCKS,
  classifyAnswer,
  extractVisit,
  fetchHealth,
  postSync,
} from "./client";
import type { ExtractResponse, VisitRecord } from "./types";
import { saveSession } from "../lib/auth";

const EMPTY_RESPONSE: ExtractResponse = {
  normalized_transcript: "x",
  fields: [],
  readback_plan: [],
  danger_alerts: [],
  meta: { visit_kind: "general", readback_cap: 4, thresholds: { green: 0.85, amber: 0.6 } },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("configuration", () => {
  it("calls the real API unless the build sets VITE_USE_MOCKS", () => {
    expect(USE_MOCKS).toBe(false);
  });
});

describe("extractVisit", () => {
  it("posts the request to /api/extract and returns the payload", async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(EMPTY_RESPONSE) }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await extractVisit({
      transcript: "Sunita, saat mahine",
      lang: "hinglish",
      noise_level: "low",
      today: "2026-11-28",
    });

    expect(result).toBe(EMPTY_RESPONSE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/extract",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "Content-Type": "application/json" }),
      }),
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body).toEqual({
      transcript: "Sunita, saat mahine",
      lang: "hinglish",
      noise_level: "low",
      today: "2026-11-28",
    });
  });

  it("raises ApiError with the status when the server rejects the input", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve({ ok: false, status: 422, json: () => Promise.resolve({}) })),
    );

    await expect(
      extractVisit({ transcript: "", lang: "hinglish", noise_level: "low", today: "2026-11-28" }),
    ).rejects.toBeInstanceOf(ApiError);

    await expect(
      extractVisit({ transcript: "", lang: "hinglish", noise_level: "low", today: "2026-11-28" }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("propagates a network failure instead of pretending it worked", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));

    await expect(
      extractVisit({ transcript: "x", lang: "hinglish", noise_level: "low", today: "2026-11-28" }),
    ).rejects.toThrow("offline");
  });
});

describe("classifyAnswer", () => {
  it("posts to /api/answer", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ intent: "confirm", value: null, display: null }),
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await classifyAnswer({
      field: "bp",
      current_value: { sys: 150, dia: 100 },
      utterance: "haan",
      lang: "hinglish",
    });

    expect(result.intent).toBe("confirm");
    expect(fetchMock).toHaveBeenCalledWith("/api/answer", expect.objectContaining({ method: "POST" }));
  });
});

describe("authenticated records", () => {
  it("sends the server session on record calls", async () => {
    saveSession({
      token: "session-token",
      user: { id: "user-1", email: "asha@example.com", created_at: "2026-12-08" },
    });
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ records: [], count: 0 }),
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { fetchRecords } = await import("./client");
    await fetchRecords();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/records",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer session-token" }),
      }),
    );
  });
});

describe("postSync local privacy", () => {
  it("never sends the device location", async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ accepted: [], rejected: [] }),
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const record = {
      id: "visit-1",
      local_location: {
        lat: 28.6139,
        lng: 77.209,
        accuracy_m: 15,
        captured_at: "2026-12-08T10:00:00.000Z",
      },
    } as VisitRecord;
    await postSync([record]);

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.records[0]).not.toHaveProperty("local_location");
  });
});

describe("fetchHealth", () => {
  it("reads the health endpoint", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ status: "ok", version: "0.1.0" }),
        }),
      ),
    );

    await expect(fetchHealth()).resolves.toEqual({ status: "ok", version: "0.1.0" });
  });
});
