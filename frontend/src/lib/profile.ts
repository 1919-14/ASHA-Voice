/**
 * Device-local worker profile and convenience PIN lock (WF-D1).
 *
 * This is not an account and not authentication for a server. The PIN keeps a
 * shared phone from casually opening the app; it is not strong security and the
 * prototype database is not encrypted at rest. Nothing here is logged or sent.
 */

import { getStore } from "./db";
import { getAccount } from "./auth";
import { getWorkerId } from "./patients";

export interface WorkerProfile {
  id: string;
  name: string;
  mobile: string;
  village: string;
  subcentre: string;
  created_at: string;
}

interface PinRecord {
  salt: string;
  hash: string;
  iterations: number;
  attempts: number;
  locked_until: number;
}

export const PROFILE_KEY = "asha-voice-profile-v1";
export const PIN_KEY = "asha-voice-pin-v1";
const ITERATIONS = 210_000;
const MAX_DELAY_MS = 15 * 60_000;

export class PinLockedError extends Error {
  readonly remainingMs: number;

  constructor(remainingMs: number) {
    super("PIN is temporarily locked");
    this.name = "PinLockedError";
    this.remainingMs = remainingMs;
  }
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function loadProfile(): WorkerProfile | null {
  return readJson<WorkerProfile>(PROFILE_KEY);
}

export function lockRemainingMs(now: number = Date.now()): number {
  const record = readJson<PinRecord>(PIN_KEY);
  if (!record || record.locked_until <= now) return 0;
  return record.locked_until - now;
}

/** PBKDF2-SHA-256 with a per-device random salt. The PIN itself is never stored. */
export async function hashPin(pin: string, salt: Uint8Array, iterations = ITERATIONS) {
  const saltBytes = new Uint8Array(salt);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBytes, iterations, hash: "SHA-256" },
    key,
    256,
  );
  return new Uint8Array(bits);
}

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index]! ^ right[index]!;
  }
  return difference === 0;
}

function delayForAttempts(attempts: number): number {
  if (attempts < 3) return 0;
  return Math.min(30_000 * 2 ** (attempts - 3), MAX_DELAY_MS);
}

export async function verifyPin(pin: string, now: number = Date.now()): Promise<boolean> {
  const record = readJson<PinRecord>(PIN_KEY);
  if (!record) return false;
  if (record.locked_until > now) {
    throw new PinLockedError(record.locked_until - now);
  }

  const derived = await hashPin(pin, base64ToBytes(record.salt), record.iterations);
  const ok = sameBytes(derived, base64ToBytes(record.hash));
  if (ok) {
    writeJson(PIN_KEY, {
      ...record,
      attempts: 0,
      locked_until: 0,
    } satisfies PinRecord);
    return true;
  }

  const attempts = record.attempts + 1;
  const delay = delayForAttempts(attempts);
  writeJson(PIN_KEY, {
    ...record,
    attempts,
    locked_until: delay > 0 ? now + delay : 0,
  } satisfies PinRecord);
  return false;
}

/**
 * Create the first local profile. Existing device records are assigned to this
 * worker; they are never deleted. The legacy device id is reused so patients
 * saved before the profile existed stay visible.
 */
export async function createProfile(
  input: Omit<WorkerProfile, "id" | "created_at">,
  pin: string,
  now: string = new Date().toISOString(),
): Promise<WorkerProfile> {
  const profile: WorkerProfile = {
    ...input,
    id: getWorkerId(),
    created_at: now,
  };
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await hashPin(pin, salt);
  writeJson(PROFILE_KEY, profile);
  writeJson(PIN_KEY, {
    salt: bytesToBase64(salt),
    hash: bytesToBase64(hash),
    iterations: ITERATIONS,
    attempts: 0,
    locked_until: 0,
  } satisfies PinRecord);

  const store = getStore();
  const records = await store.all();
  const owner = getAccount()?.id ?? profile.id;
  for (const record of records) {
    if (!record.worker_id) await store.save({ ...record, worker_id: owner });
  }
  return profile;
}

/** Used only after the explicit two-step confirmation in the lock screen. */
export async function wipeLocalData(): Promise<void> {
  const databases = ["asha-voice", "asha-voice-patients"];
  await Promise.all(
    databases.map(
      (name) =>
        new Promise<void>((resolve) => {
          if (typeof indexedDB === "undefined") {
            resolve();
            return;
          }
          const request = indexedDB.deleteDatabase(name);
          request.onsuccess = () => resolve();
          request.onerror = () => resolve();
          request.onblocked = () => resolve();
        }),
    ),
  );
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith("asha")) localStorage.removeItem(key);
    }
  } catch {
    // Storage refusal is reported by the caller as an inability to wipe.
  }
}
