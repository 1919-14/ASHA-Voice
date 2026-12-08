import { describe, expect, it } from "vitest";

import {
  buildAudioClip,
  createMemoryAudioStore,
  type AudioClip,
} from "./audioQueue";

function clip(overrides: Partial<AudioClip> = {}): AudioClip {
  return {
    ...buildAudioClip({
      blob: new Blob(["voice-note"], { type: "audio/webm" }),
      durationMs: 1200,
      lang: "hinglish",
      workerId: "worker-1",
      now: 1000,
    }),
    ...overrides,
  };
}

describe("local audio queue", () => {
  it("stores the exact blob and metadata in memory", async () => {
    const store = createMemoryAudioStore();
    const saved = clip();
    await store.save(saved);

    const rows = await store.all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(saved.id);
    expect(rows[0]?.duration_ms).toBe(1200);
    expect(rows[0]?.mime_type).toBe("audio/webm");
    expect(rows[0]?.blob.size).toBe(saved.blob.size);
    expect(rows[0]?.size_bytes).toBe(saved.blob.size);
  });

  it("clamps duration to the 30-second recorder limit", () => {
    const saved = buildAudioClip({
      blob: new Blob(["x"]),
      durationMs: 90_000,
      lang: "en",
      workerId: "w",
    });
    expect(saved.duration_ms).toBe(30_000);
  });

  it("deletes the blob and its row, and scopes by worker", async () => {
    const store = createMemoryAudioStore();
    const first = clip();
    const second = clip({ id: "clip-other", worker_id: "worker-2" });
    await store.save(first);
    await store.save(second);

    await store.delete(first.id);
    expect(await store.all()).toEqual([second]);
    expect((await store.all()).filter((row) => row.worker_id === "worker-2")).toHaveLength(1);
  });
});
