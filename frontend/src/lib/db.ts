/**
 * Local persistence: IndexedDB when the browser has it, memory when it does not.
 *
 * Two stores:
 *   records — every visit ever saved on this device, with a `pending` flag
 *   queue   — the ids still waiting to reach the server
 *
 * The queue is what makes the sync safe to retry: a record leaves the queue only
 * when the server accepted it or rejected it for a reason worth showing someone.
 */

import type { AlternativeInput, Lang, NoiseLevel, VisitRecord } from "../api/types";

export type { VisitRecord };
export interface QueueItem {
  id: string;
  queued_at: string;
}

/** WF-F1: a note whose extraction failed, kept raw until the worker retries or deletes it. */
export interface FailedNote {
  id: string;
  worker_id: string;
  created_at: string;
  transcript: string;
  alternatives: AlternativeInput[];
  lang: Lang;
  noise_level: NoiseLevel;
  asr_confidence: number | null;
  review_status: "needs_review";
  attempts: number;
}

export interface RecordStore {
  save(record: VisitRecord): Promise<void>;
  all(): Promise<VisitRecord[]>;
  pending(): Promise<VisitRecord[]>;
  markSynced(ids: string[]): Promise<void>;
  markRejected(id: string, reasons: string[]): Promise<void>;
  enqueue(item: QueueItem): Promise<void>;
  queue(): Promise<QueueItem[]>;
  dequeue(ids: string[]): Promise<void>;
  saveFailed(note: FailedNote): Promise<void>;
  failed(): Promise<FailedNote[]>;
  deleteFailed(id: string): Promise<void>;
}

const DB_NAME = "asha-voice";
const DB_VERSION = 2;
const RECORDS = "records";
const QUEUE = "queue";
const FAILED = "failed";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(RECORDS)) {
        database.createObjectStore(RECORDS, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains(QUEUE)) {
        database.createObjectStore(QUEUE, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains(FAILED)) {
        database.createObjectStore(FAILED, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("cannot open the database"));
  });
}

function run<T>(
  database: IDBDatabase,
  stores: string[],
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(stores, mode);
    const request = work(transaction);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("the database rejected the request"));
  });
}

export function createIndexedDbStore(): RecordStore {
  let database: Promise<IDBDatabase> | null = null;
  const db = () => (database ??= openDatabase());

  return {
    async save(record) {
      const handle = await db();
      await run(handle, [RECORDS], "readwrite", (tx) => tx.objectStore(RECORDS).put(record));
    },

    async all() {
      const handle = await db();
      const rows = await run<VisitRecord[]>(handle, [RECORDS], "readonly", (tx) =>
        tx.objectStore(RECORDS).getAll(),
      );
      return rows.sort((a, b) => b.saved_at.localeCompare(a.saved_at));
    },

    async pending() {
      const rows = await this.all();
      return rows.filter((record) => record.pending);
    },

    async markSynced(ids) {
      if (ids.length === 0) return;
      const handle = await db();
      const store = handle.transaction([RECORDS], "readwrite").objectStore(RECORDS);
      for (const id of ids) {
        const current = await new Promise<VisitRecord | undefined>((resolve, reject) => {
          const request = store.get(id);
          request.onsuccess = () => resolve(request.result as VisitRecord | undefined);
          request.onerror = () => reject(request.error);
        });
        if (current) {
          store.put({ ...current, pending: false, sync_error: null });
        }
      }
    },

    async markRejected(id, reasons) {
      const handle = await db();
      const store = handle.transaction([RECORDS], "readwrite").objectStore(RECORDS);
      const current = await new Promise<VisitRecord | undefined>((resolve, reject) => {
        const request = store.get(id);
        request.onsuccess = () => resolve(request.result as VisitRecord | undefined);
        request.onerror = () => reject(request.error);
      });
      if (current) {
        store.put({ ...current, pending: true, sync_error: reasons.join("; ") });
      }
    },

    async enqueue(item) {
      const handle = await db();
      await run(handle, [QUEUE], "readwrite", (tx) => tx.objectStore(QUEUE).put(item));
    },

    async queue() {
      const handle = await db();
      return run<QueueItem[]>(handle, [QUEUE], "readonly", (tx) => tx.objectStore(QUEUE).getAll());
    },

    async dequeue(ids) {
      if (ids.length === 0) return;
      const handle = await db();
      const store = handle.transaction([QUEUE], "readwrite").objectStore(QUEUE);
      for (const id of ids) store.delete(id);
    },

    async saveFailed(note) {
      const handle = await db();
      await run(handle, [FAILED], "readwrite", (tx) => tx.objectStore(FAILED).put(note));
    },

    async failed() {
      const handle = await db();
      const rows = await run<FailedNote[]>(handle, [FAILED], "readonly", (tx) =>
        tx.objectStore(FAILED).getAll(),
      );
      return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
    },

    async deleteFailed(id) {
      const handle = await db();
      await run(handle, [FAILED], "readwrite", (tx) => tx.objectStore(FAILED).delete(id));
    },
  };
}

/** Same contract, no browser. Used by tests and by browsers that refuse storage. */
export function createMemoryStore(): RecordStore {
  const records = new Map<string, VisitRecord>();
  const queueMap = new Map<string, QueueItem>();
  const failedMap = new Map<string, FailedNote>();

  return {
    async save(record) {
      records.set(record.id, { ...record });
    },
    async all() {
      return [...records.values()]
        .map((record) => ({ ...record }))
        .sort((a, b) => b.saved_at.localeCompare(a.saved_at));
    },
    async pending() {
      return [...records.values()].filter((record) => record.pending).map((r) => ({ ...r }));
    },
    async markSynced(ids) {
      for (const id of ids) {
        const current = records.get(id);
        if (current) records.set(id, { ...current, pending: false, sync_error: null });
      }
    },
    async markRejected(id, reasons) {
      const current = records.get(id);
      if (current) {
        records.set(id, { ...current, pending: true, sync_error: reasons.join("; ") });
      }
    },
    async enqueue(item) {
      queueMap.set(item.id, { ...item });
    },
    async queue() {
      return [...queueMap.values()].map((item) => ({ ...item }));
    },
    async dequeue(ids) {
      for (const id of ids) queueMap.delete(id);
    },
    async saveFailed(note) {
      failedMap.set(note.id, { ...note, alternatives: [...note.alternatives] });
    },
    async failed() {
      return [...failedMap.values()]
        .map((note) => ({ ...note, alternatives: [...note.alternatives] }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async deleteFailed(id) {
      failedMap.delete(id);
    },
  };
}

let fallbackStore: RecordStore | null = null;

/**
 * Scope a store to one local worker. Old records without a worker are excluded
 * until the first-profile migration assigns them; they are never shown to a
 * second worker.
 */
function scopedStore(base: RecordStore, workerId: string): RecordStore {
  const own = (record: VisitRecord) => record.worker_id === workerId;
  const ownFailed = (note: FailedNote) => note.worker_id === workerId;
  return {
    save(record) {
      return base.save({ ...record, worker_id: workerId });
    },
    async all() {
      return (await base.all()).filter(own);
    },
    async pending() {
      return (await base.pending()).filter(own);
    },
    markSynced(ids) {
      return base.markSynced(ids);
    },
    markRejected(id, reasons) {
      return base.markRejected(id, reasons);
    },
    enqueue(item) {
      return base.enqueue(item);
    },
    async queue() {
      const ids = new Set((await base.all()).filter(own).map((record) => record.id));
      return (await base.queue()).filter((item) => ids.has(item.id));
    },
    dequeue(ids) {
      return base.dequeue(ids);
    },
    saveFailed(note) {
      return base.saveFailed({ ...note, worker_id: workerId });
    },
    async failed() {
      return (await base.failed()).filter(ownFailed);
    },
    deleteFailed(id) {
      return base.deleteFailed(id);
    },
  };
}

/** The store the app uses: IndexedDB if present, memory otherwise. */
export function getStore(workerId?: string): RecordStore {
  const base =
    typeof indexedDB === "undefined"
      ? (fallbackStore ??= createMemoryStore())
      : createIndexedDbStore();
  return workerId ? scopedStore(base, workerId) : base;
}
