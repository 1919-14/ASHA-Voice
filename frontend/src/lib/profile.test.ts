import { beforeEach, describe, expect, it } from "vitest";

import { buildVisitRecord } from "./storage";
import { initialState } from "../state/visitMachine";
import {
  createProfile,
  hashPin,
  loadProfile,
  lockRemainingMs,
  PinLockedError,
  PIN_KEY,
  PROFILE_KEY,
  verifyPin,
} from "./profile";
import { getStore } from "./db";

beforeEach(() => {
  localStorage.clear();
});

const input = {
  name: "Sunita Devi",
  mobile: "9876543210",
  village: "Rampur",
  subcentre: "Rampur SC",
};

describe("PIN hashing", () => {
  it("stores only a salted PBKDF2 hash, never the PIN", async () => {
    await createProfile(input, "1234");

    const stored = JSON.parse(localStorage.getItem(PIN_KEY) ?? "{}");
    expect(stored.hash).toBeTruthy();
    expect(stored.salt).toBeTruthy();
    expect(stored.iterations).toBeGreaterThanOrEqual(100_000);
    expect(JSON.stringify(stored)).not.toContain("1234");
    expect(JSON.stringify(loadProfile())).not.toContain("1234");
  });

  it("uses a different salt per profile", async () => {
    const saltA = new Uint8Array(16).fill(1);
    const saltB = new Uint8Array(16).fill(2);
    const hashA = await hashPin("1234", saltA, 1000);
    const hashB = await hashPin("1234", saltB, 1000);
    expect(Array.from(hashA).join(",")).not.toBe(Array.from(hashB).join(","));
  });

  it("verifies the right PIN and rejects a wrong one", async () => {
    await createProfile(input, "1234");
    await expect(verifyPin("1234")).resolves.toBe(true);
    await expect(verifyPin("4321")).resolves.toBe(false);
  });
});

describe("attempt delays", () => {
  it("locks after repeated failures and refuses during the wait", async () => {
    await createProfile(input, "1234");
    const now = Date.parse("2026-12-08T10:00:00Z");

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expect(verifyPin("0000", now)).resolves.toBe(false);
    }
    expect(lockRemainingMs(now)).toBeGreaterThan(0);
    await expect(verifyPin("1234", now)).rejects.toBeInstanceOf(PinLockedError);

    // After the wait, the correct PIN works and the counter resets.
    const later = now + lockRemainingMs(now) + 1;
    await expect(verifyPin("1234", later)).resolves.toBe(true);
    expect(lockRemainingMs(later)).toBe(0);
  });
});

describe("profile and record migration", () => {
  it("assigns pre-profile records to the first worker without deleting them", async () => {
    const legacy = buildVisitRecord(initialState(), null, Date.parse("2026-12-01T10:00:00Z"));
    const unowned = { ...legacy, id: "legacy-1" };
    delete unowned.worker_id;
    await getStore().save(unowned);
    expect(await getStore().all()).toHaveLength(1);

    const profile = await createProfile(input, "1234");
    expect(loadProfile()?.id).toBe(profile.id);

    const rows = await getStore().all();
    expect(rows.map((row) => row.id)).toEqual(["legacy-1"]);
    expect(rows[0]?.worker_id).toBe(profile.id);
  });

  it("keeps a second worker from seeing the first worker's records", async () => {
    const first = await createProfile(input, "1234");
    await getStore(first.id).save(
      buildVisitRecord(initialState(), null, Date.parse("2026-12-08T10:00:00Z")),
    );

    expect(await getStore(first.id).all()).toHaveLength(1);
    expect(await getStore("worker-other").all()).toHaveLength(0);
  });

  it("does not put the worker id or PIN on the server payload shape", async () => {
    await createProfile(input, "1234");
    const record = buildVisitRecord(initialState(), null, Date.parse("2026-12-08T10:00:00Z"));
    expect(record.worker_id).toBeTruthy();

    const { withoutLocalLocation } = await import("./location");
    expect(withoutLocalLocation(record)).not.toHaveProperty("worker_id");
  });
});

describe("profile storage", () => {
  it("keeps the profile on the device only", async () => {
    await createProfile(input, "1234");
    const profile = loadProfile();
    expect(profile).toMatchObject({ name: "Sunita Devi", village: "Rampur" });
    expect(localStorage.getItem(PROFILE_KEY)).toBeTruthy();
    expect(localStorage.getItem(PROFILE_KEY)).not.toContain("1234");
  });
});
