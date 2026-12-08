import { describe, expect, it } from "vitest";

import type { StoredRecord } from "../api/types";
import { createMemoryStore } from "./db";
import { mergeRemoteRecords } from "./syncDown";

const remote = {
  id: "remote-1",
  saved_at: "2026-12-08T10:00:00+00:00",
  visit_kind: "general",
  transcript: "sunita bp 120/80",
  lang: "hinglish",
  noise_level: "low",
  asr_confidence: 0.9,
  fields: [],
  corrections: 0,
  readbacks: 0,
  alerts: [],
  duration_ms: 1000,
  summary: "from HF",
  received_at: "2026-12-08T10:01:00+00:00",
} as StoredRecord;

describe("mergeRemoteRecords", () => {
  it("adds server records to the local cache as synced", async () => {
    const store = createMemoryStore();
    expect(await mergeRemoteRecords(store, [remote])).toBe(1);

    const rows = await store.all();
    expect(rows[0]).toMatchObject({
      id: "remote-1",
      summary: "from HF",
      pending: false,
      sync_error: null,
    });
    expect(rows[0]).not.toHaveProperty("received_at");
  });

  it("does not overwrite a local pending copy with an older server row", async () => {
    const store = createMemoryStore();
    await store.save({
      ...remote,
      summary: "local pending",
      pending: true,
      sync_error: null,
    });

    expect(await mergeRemoteRecords(store, [remote])).toBe(0);
    expect((await store.all())[0]?.summary).toBe("local pending");
  });

  it("is idempotent across repeated pulls", async () => {
    const store = createMemoryStore();
    await mergeRemoteRecords(store, [remote]);
    expect(await mergeRemoteRecords(store, [remote])).toBe(0);
    expect(await store.all()).toHaveLength(1);
  });
});
