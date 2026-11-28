/**
 * Pushing queued records to the server.
 *
 * The rules that matter:
 *   - a record leaves the queue only when the server answered for it;
 *   - "accepted" includes ids the server already had, so retrying is safe;
 *   - a rejection is kept with its reasons rather than retried forever;
 *   - a network failure changes nothing, so the next attempt has the same queue.
 */

import type { RecordStore, VisitRecord } from "./db";

export interface SyncResult {
  accepted: string[];
  rejected: { id: string; reasons: string[] }[];
}

export interface SyncOutcome {
  ok: boolean;
  accepted: number;
  rejected: number;
  /** True when a rejection left a record needing a human. */
  needsAttention: boolean;
  error?: string;
}

export async function syncQueue(
  store: RecordStore,
  send: (records: VisitRecord[]) => Promise<SyncResult>,
): Promise<SyncOutcome> {
  const queued = await store.queue();
  if (queued.length === 0) {
    return { ok: true, accepted: 0, rejected: 0, needsAttention: false };
  }

  const queuedIds = new Set(queued.map((item) => item.id));
  const pending = (await store.pending()).filter((record) => queuedIds.has(record.id));

  if (pending.length === 0) {
    // Queue entries with no record behind them (deleted, or a stale entry).
    await store.dequeue(queued.map((item) => item.id));
    return { ok: true, accepted: 0, rejected: 0, needsAttention: false };
  }

  let result: SyncResult;
  try {
    result = await send(pending);
  } catch (error) {
    return {
      ok: false,
      accepted: 0,
      rejected: 0,
      needsAttention: false,
      error: error instanceof Error ? error.message : "sync failed",
    };
  }

  if (result.accepted.length > 0) {
    await store.markSynced(result.accepted);
    await store.dequeue(result.accepted);
  }

  for (const rejected of result.rejected) {
    await store.markRejected(rejected.id, rejected.reasons);
    await store.dequeue([rejected.id]);
  }

  return {
    ok: true,
    accepted: result.accepted.length,
    rejected: result.rejected.length,
    needsAttention: result.rejected.length > 0,
  };
}
