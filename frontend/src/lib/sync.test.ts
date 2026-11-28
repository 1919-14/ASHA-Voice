import { describe, expect, it, vi } from "vitest";

import type { VisitRecord } from "../api/types";
import { createMemoryStore } from "./db";
import { syncQueue } from "./sync";

function record(id: string, over: Partial<VisitRecord> = {}): VisitRecord {
  return {
    id,
    saved_at: "2026-11-29T01:00:00.000Z",
    visit_kind: "antenatal",
    transcript: "sunita",
    lang: "hinglish",
    noise_level: "low",
    asr_confidence: 0.81,
    fields: [
      { name: "name", value: "Sunita", display: "Sunita", status: "green", corrected: false },
    ],
    corrections: 0,
    readbacks: 1,
    alerts: [],
    duration_ms: 30000,
    pending: true,
    sync_error: null,
    ...over,
  };
}

async function seeded(ids: string[]) {
  const store = createMemoryStore();
  for (const id of ids) {
    await store.save(record(id));
    await store.enqueue({ id, queued_at: "2026-11-29T01:00:00.000Z" });
  }
  return store;
}

describe("syncQueue", () => {
  it("does nothing when the queue is empty", async () => {
    const store = createMemoryStore();
    const send = vi.fn();

    const outcome = await syncQueue(store, send);

    expect(send).not.toHaveBeenCalled();
    expect(outcome).toEqual({ ok: true, accepted: 0, rejected: 0, needsAttention: false });
  });

  it("sends only queued records and clears them once accepted", async () => {
    const store = await seeded(["a", "b"]);
    await store.save(record("synced_earlier", { pending: false }));
    const send = vi.fn(async (records: VisitRecord[]) => ({
      accepted: records.map((item) => item.id),
      rejected: [],
    }));

    const outcome = await syncQueue(store, send);

    expect(send).toHaveBeenCalledTimes(1);
    const sent = send.mock.calls[0]?.[0] ?? [];
    expect(sent.map((item) => item.id).sort()).toEqual(["a", "b"]);
    expect(outcome).toMatchObject({ ok: true, accepted: 2, rejected: 0 });
    expect(await store.queue()).toEqual([]);
    expect((await store.all()).every((item) => item.pending === false)).toBe(true);
  });

  it("keeps a rejected record with its reasons and stops retrying it", async () => {
    const store = await seeded(["bad"]);
    const send = async () => ({
      accepted: [],
      rejected: [{ id: "bad", reasons: ["saved_at: must be an ISO-8601 timestamp"] }],
    });

    const outcome = await syncQueue(store, send);

    expect(outcome).toMatchObject({ ok: true, accepted: 0, rejected: 1, needsAttention: true });
    const stored = (await store.all())[0];
    expect(stored?.sync_error).toContain("ISO-8601");
    // Out of the queue, so a later sync does not resend it.
    expect(await store.queue()).toEqual([]);
  });

  it("changes nothing when the network fails, so the next attempt retries", async () => {
    const store = await seeded(["a"]);
    const send = async () => {
      throw new Error("offline");
    };

    const outcome = await syncQueue(store, send);

    expect(outcome).toMatchObject({ ok: false, accepted: 0, error: "offline" });
    expect((await store.queue()).map((item) => item.id)).toEqual(["a"]);
    expect((await store.all())[0]?.pending).toBe(true);
  });

  it("drops queue entries that have no record behind them", async () => {
    const store = createMemoryStore();
    await store.enqueue({ id: "ghost", queued_at: "2026-11-29T01:00:00.000Z" });
    const send = vi.fn();

    await syncQueue(store, send);

    expect(send).not.toHaveBeenCalled();
    expect(await store.queue()).toEqual([]);
  });

  it("treats an already-stored record as accepted without duplicating it", async () => {
    const store = await seeded(["a"]);
    const send = async (records: VisitRecord[]) => ({
      accepted: records.map((item) => item.id),
      rejected: [],
    });

    await syncQueue(store, send);
    await store.save(record("a"));
    await store.enqueue({ id: "a", queued_at: "2026-11-29T02:00:00.000Z" });
    const second = await syncQueue(store, send);

    expect(second.accepted).toBe(1);
    expect(await store.all()).toHaveLength(1);
  });
});

describe("the memory store", () => {
  it("lists newest first", async () => {
    const store = createMemoryStore();
    await store.save(record("old", { saved_at: "2026-11-01T00:00:00.000Z" }));
    await store.save(record("new", { saved_at: "2026-11-29T00:00:00.000Z" }));

    expect((await store.all()).map((item) => item.id)).toEqual(["new", "old"]);
  });

  it("only reports records that still need sending", async () => {
    const store = createMemoryStore();
    await store.save(record("pending"));
    await store.save(record("done", { pending: false }));

    expect((await store.pending()).map((item) => item.id)).toEqual(["pending"]);
  });
});
