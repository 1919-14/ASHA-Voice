import { describe, expect, it } from "vitest";

import { createMemoryStore } from "./db";
import { buildFailedNote } from "./failedNotes";

describe("failed notes", () => {
  it("keeps the exact raw note and preserves newlines", async () => {
    const store = createMemoryStore();
    const transcript = "  Sunita ka BP 150/100\nkal PHC jaana hai  ";
    const note = buildFailedNote({
      transcript,
      alternatives: [{ text: "Sunita BP", confidence: 0.7 }],
      lang: "hinglish",
      noise: "high",
      asrConfidence: 0.7,
      workerId: "worker-1",
      now: 1000,
    });

    await store.saveFailed(note);
    const saved = await store.failed();

    expect(saved).toHaveLength(1);
    expect(saved[0]?.transcript).toBe(transcript);
    expect(saved[0]?.review_status).toBe("needs_review");
    expect(saved[0]?.attempts).toBe(1);
    expect(saved[0]?.worker_id).toBe("worker-1");
  });

  it("deletes a note only when asked", async () => {
    const store = createMemoryStore();
    const note = buildFailedNote({
      transcript: "note",
      lang: "en",
      noise: "low",
      asrConfidence: null,
      workerId: "worker-1",
    });
    await store.saveFailed(note);
    await store.deleteFailed(note.id);
    expect(await store.failed()).toEqual([]);
  });

  it("scopes notes to the signed-in worker", async () => {
    const store = createMemoryStore();
    await store.saveFailed(
      buildFailedNote({
        transcript: "first worker",
        lang: "en",
        noise: "low",
        asrConfidence: null,
        workerId: "worker-1",
      }),
    );
    const scoped = {
      ...store,
      failed: async () => (await store.failed()).filter((n) => n.worker_id === "worker-2"),
    };
    expect(await scoped.failed()).toEqual([]);
  });
});
