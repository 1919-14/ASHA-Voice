/**
 * FED-1: what this device learns from its own corrections.
 *
 * A local IndexedDB store (memory when the browser refuses storage) keeps the
 * spellings the worker corrected, names and villages she confirmed, and counts by
 * field. It is sent as `lexicon_hints` on the next extraction and can be forgotten
 * entirely from the Metrics screen. Nothing here leaves the device unless the
 * worker syncs records, and the hints are not part of a synced record.
 */

import type { LexiconHints } from "../api/types";
import type { FieldState } from "../state/visitMachine";

export interface LearningState {
  aliases: Record<string, string>;
  names: string[];
  villages: string[];
  corrections: Record<string, number>;
}

export const EMPTY_LEARNING: LearningState = {
  aliases: {},
  names: [],
  villages: [],
  corrections: {},
};

const DB_NAME = "asha-voice-learning";
const STORE = "learning";
const KEY = "state";

let memory: LearningState | null = null;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("learning store refused"));
  });
}

async function read(): Promise<LearningState> {
  if (typeof indexedDB === "undefined") return memory ?? EMPTY_LEARNING;
  try {
    const database = await open();
    return await new Promise((resolve, reject) => {
      const request = database
        .transaction([STORE], "readonly")
        .objectStore(STORE)
        .get(KEY);
      request.onsuccess = () =>
        resolve((request.result?.state as LearningState | undefined) ?? EMPTY_LEARNING);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return memory ?? EMPTY_LEARNING;
  }
}

async function write(state: LearningState): Promise<void> {
  memory = state;
  if (typeof indexedDB === "undefined") return;
  try {
    const database = await open();
    await new Promise<void>((resolve, reject) => {
      const request = database
        .transaction([STORE], "readwrite")
        .objectStore(STORE)
        .put({ key: KEY, state });
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch {
    // The in-memory copy still serves this session.
  }
}

/** Pure, so the learning curve and the unit tests use the same rule. */
export function learnFrom(
  fields: FieldState[],
  previous: LearningState = EMPTY_LEARNING,
): LearningState {
  const next: LearningState = {
    aliases: { ...previous.aliases },
    names: [...previous.names],
    villages: [...previous.villages],
    corrections: { ...previous.corrections },
  };
  for (const entry of fields) {
    if (!entry.corrected) continue;
    const name = entry.field.name;
    next.corrections[name] = (next.corrections[name] ?? 0) + 1;
    if (name !== "name" && name !== "village") continue;
    const spoken = entry.field.display.trim().toLowerCase();
    const confirmed = entry.display.trim();
    if (!confirmed) continue;
    if (spoken && spoken !== confirmed.toLowerCase() && spoken.length >= 3) {
      next.aliases[spoken] = confirmed;
    }
    const list = name === "name" ? next.names : next.villages;
    if (!list.some((value) => value.toLowerCase() === confirmed.toLowerCase())) {
      list.push(confirmed);
    }
  }
  return next;
}

export function hintsFor(state: LearningState | null | undefined): LexiconHints | undefined {
  if (!state) return undefined;
  const empty =
    Object.keys(state.aliases).length === 0 &&
    state.names.length === 0 &&
    state.villages.length === 0;
  if (empty) return undefined;
  return {
    aliases: state.aliases,
    names: state.names,
    villages: state.villages,
    corrections: state.corrections,
  };
}

export function learnedCount(state: LearningState | null | undefined): number {
  if (!state) return 0;
  return (
    Object.keys(state.aliases).length +
    state.names.length +
    state.villages.length
  );
}

export async function loadLearning(): Promise<LearningState> {
  return read();
}

export async function rememberVisit(fields: FieldState[]): Promise<LearningState> {
  const next = learnFrom(fields, await read());
  await write(next);
  return next;
}

export async function forgetLearning(): Promise<void> {
  memory = EMPTY_LEARNING;
  if (typeof indexedDB === "undefined") return;
  try {
    const database = await open();
    await new Promise<void>((resolve, reject) => {
      const request = database
        .transaction([STORE], "readwrite")
        .objectStore(STORE)
        .delete(KEY);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch {
    // Memory is already cleared; the next write replaces the stored copy.
  }
}
