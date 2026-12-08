/**
 * Pulling the account's records from HF into the offline cache.
 *
 * Only ids this device has never seen are inserted. A local pending record is the
 * newer copy until it has been accepted, so a stale server row cannot overwrite it.
 */

import type { RecordStore, VisitRecord } from "./db";
import type { StoredRecord } from "../api/types";

export async function mergeRemoteRecords(
  store: RecordStore,
  remote: readonly StoredRecord[],
): Promise<number> {
  const local = await store.all();
  const known = new Set(local.map((record) => record.id));
  let added = 0;
  for (const raw of remote) {
    if (known.has(raw.id)) continue;
    const { received_at: _receivedAt, ...record } = raw;
    await store.save({
      ...(record as Omit<VisitRecord, "pending" | "sync_error">),
      pending: false,
      sync_error: null,
    });
    known.add(raw.id);
    added += 1;
  }
  return added;
}
