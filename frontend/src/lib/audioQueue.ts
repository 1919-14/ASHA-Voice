/**
 * WF-F3: short audio clips that stay on this device until the worker acts.
 *
 * This store is separate from visits, the sync queue and the learning store. No
 * method here uploads, logs or federates a blob. The only cloud path is an explicit
 * transcribe action in the UI, gated by the existing key capability and consent.
 */

import type { Lang } from "../api/types";

export const AUDIO_QUEUE_ENABLED = true;
const MAX_CLIP_MS = 30_000;

export interface AudioClip {
  id: string;
  worker_id: string;
  created_at: string;
  duration_ms: number | null;
  mime_type: string;
  size_bytes: number;
  blob: Blob;
  status: "local" | "failed";
  lang: Lang;
}

export interface AudioStore {
  save(clip: AudioClip): Promise<void>;
  all(): Promise<AudioClip[]>;
  delete(id: string): Promise<void>;
}

const DB_NAME = "asha-voice-audio";
const DB_VERSION = 1;
const CLIPS = "clips";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(CLIPS)) {
        request.result.createObjectStore(CLIPS, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("cannot open audio store"));
  });
}

export function createIndexedAudioStore(): AudioStore {
  let database: Promise<IDBDatabase> | null = null;
  const db = () => (database ??= openDatabase());

  return {
    async save(clip) {
      const handle = await db();
      await new Promise<void>((resolve, reject) => {
        const request = handle
          .transaction([CLIPS], "readwrite")
          .objectStore(CLIPS)
          .put(clip);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    },
    async all() {
      const handle = await db();
      const rows = await new Promise<AudioClip[]>((resolve, reject) => {
        const request = handle
          .transaction([CLIPS], "readonly")
          .objectStore(CLIPS)
          .getAll();
        request.onsuccess = () => resolve(request.result as AudioClip[]);
        request.onerror = () => reject(request.error);
      });
      return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async delete(id) {
      const handle = await db();
      await new Promise<void>((resolve, reject) => {
        const request = handle
          .transaction([CLIPS], "readwrite")
          .objectStore(CLIPS)
          .delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    },
  };
}

export function createMemoryAudioStore(): AudioStore {
  const clips = new Map<string, AudioClip>();
  return {
    async save(clip) {
      clips.set(clip.id, { ...clip });
    },
    async all() {
      return [...clips.values()]
        .map((clip) => ({ ...clip }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async delete(id) {
      clips.delete(id);
    },
  };
}

function scopedStore(base: AudioStore, workerId: string): AudioStore {
  return {
    save(clip) {
      return base.save({ ...clip, worker_id: workerId });
    },
    async all() {
      return (await base.all()).filter((clip) => clip.worker_id === workerId);
    },
    delete(id) {
      return base.delete(id);
    },
  };
}

let fallback: AudioStore | null = null;

export function getAudioStore(workerId?: string): AudioStore {
  const base =
    typeof indexedDB === "undefined"
      ? (fallback ??= createMemoryAudioStore())
      : createIndexedAudioStore();
  return workerId ? scopedStore(base, workerId) : base;
}

export function newAudioId(now: number = Date.now()): string {
  return `clip_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function buildAudioClip(input: {
  blob: Blob;
  durationMs: number | null;
  lang: Lang;
  workerId: string;
  now?: number;
}): AudioClip {
  const now = input.now ?? Date.now();
  const duration =
    input.durationMs === null
      ? null
      : Math.max(0, Math.min(MAX_CLIP_MS, Math.round(input.durationMs)));
  return {
    id: newAudioId(now),
    worker_id: input.workerId,
    created_at: new Date(now).toISOString(),
    duration_ms: duration,
    mime_type: input.blob.type || "audio/webm",
    size_bytes: input.blob.size,
    blob: input.blob,
    status: "local",
    lang: input.lang,
  };
}
