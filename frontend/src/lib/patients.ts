/**
 * Device-local patients and conservative matching (WF-B1).
 *
 * A patient is not a server row. The app must keep working with no network, so
 * identity, anchors and the link from a visit to a patient live in a separate
 * IndexedDB database. Nothing here is sent to the API or the federated report.
 *
 * Matching is deliberately conservative: a shared first name is not a person.
 * A match needs a normalised name AND village; guardian is used only to choose
 * between multiple people who already share those two.
 */

import type { VisitRecord } from "../api/types";
import { normalizeName, normalizeVillage } from "./tracker";

export type Track = "ANC" | "HBNC" | "GENERAL";

export interface Patient {
  id: string;
  worker_id: string;
  name: string;
  /** Normalised matching key; not a diagnosis or an official identifier. */
  phonetic_key: string;
  guardian_name?: string;
  tola_address?: string;
  village: string;
  phone?: string;
  /** Local-only. Never sent, logged or included in a federated payload. */
  rch_id?: string;
  active_track: Track;
  lmp_date?: string;
  edd?: string;
  gravida?: number;
  high_risk?: boolean;
  dob?: string;
  birth_weight_kg?: number;
  delivery_place?: string;
  low_birth_weight?: boolean;
  created_at: string;
  updated_at: string;
}

export interface PatientInput {
  name?: string | null;
  village?: string | null;
  guardian_name?: string | null;
  tola_address?: string | null;
  phone?: string | null;
  rch_id?: string | null;
  active_track?: Track | null;
  lmp_date?: string | null;
  pregnancy_months?: number | null;
  baby_age_days?: number | null;
  birth_weight_kg?: number | null;
  delivery_place?: string | null;
}

export interface PatientMatch {
  kind: "one" | "ambiguous" | "none";
  patients: Patient[];
  /** A human question for the ambiguous case, e.g. "Sunita, Ramesh ki patni?" */
  question?: string;
}

const HONORIFICS = new Set(["ji", "jee", "shri", "sri", "smt", "mr", "mrs", "ms", "dr"]);

function words(value: string): string[] {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length > 0 && !HONORIFICS.has(token));
}

/** The matching key is the normalised name, not a claimed national ID. */
export function phoneticKey(name: string): string {
  return words(name).join(" ");
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function number(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function field(record: VisitRecord, name: string): unknown {
  return record.fields.find((entry) => entry.name === name)?.value;
}

export function inputFromVisit(record: VisitRecord): PatientInput {
  return {
    name: text(field(record, "name")),
    village: text(field(record, "village")),
    guardian_name: text(field(record, "guardian_name")),
    tola_address: text(field(record, "tola_address")),
    phone: text(field(record, "phone")),
    active_track: trackFromVisit(record),
    lmp_date: text(field(record, "lmp_date")),
    pregnancy_months: number(field(record, "pregnancy_months")),
    baby_age_days: number(field(record, "baby_age_days")),
    birth_weight_kg: number(field(record, "baby_weight_kg")),
    delivery_place: text(field(record, "delivery_place")),
  };
}

export function trackFromVisit(record: VisitRecord): Track {
  const explicit = field(record, "track");
  if (explicit === "ANC" || explicit === "HBNC" || explicit === "GENERAL") {
    return explicit;
  }
  if (record.visit_kind === "antenatal") return "ANC";
  if (record.visit_kind === "newborn") return "HBNC";
  const names = new Set(record.fields.map((entry) => entry.name));
  if (names.has("pregnancy_months") || names.has("lmp_date")) return "ANC";
  if (names.has("baby_age_days") || names.has("baby_weight_kg")) return "HBNC";
  return "GENERAL";
}

function isoDate(value: string): Date | null {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** EDD = LMP + 280 days, using UTC dates so leap years do not shift the day. */
export function eddFromLmp(lmp: string): string | null {
  const start = isoDate(lmp);
  if (!start) return null;
  const edd = new Date(start.getTime() + 280 * 86_400_000);
  return edd.toISOString().slice(0, 10);
}

/** Estimate DOB from the baby's age on the visit date. */
export function dobFromAge(visitDate: string, ageDays: number): string | null {
  const visit = isoDate(visitDate);
  if (!visit || !Number.isFinite(ageDays) || ageDays < 0) return null;
  const dob = new Date(visit.getTime() - Math.round(ageDays) * 86_400_000);
  return dob.toISOString().slice(0, 10);
}

function matchedIdentity(patient: Patient, input: PatientInput): boolean {
  const name = text(input.name);
  const village = text(input.village);
  if (!name || !village) return false;
  return (
    patient.phonetic_key === normalizeName(name) &&
    normalizeVillage(patient.village) === normalizeVillage(village)
  );
}

function guardianMatches(patient: Patient, input: PatientInput): boolean {
  const guardian = text(input.guardian_name);
  if (!guardian) return true;
  return (patient.guardian_name ?? "").toLowerCase() === guardian.toLowerCase();
}

function question(patient: Patient): string {
  const guardian = patient.guardian_name
    ? `, ${patient.guardian_name} ki ${patient.active_track === "HBNC" ? "maa" : "patni"}`
    : "";
  return `${patient.name}${guardian}, ${patient.tola_address ?? patient.village}?`;
}

/**
 * One match, an ambiguity to resolve, or a new patient.
 *
 * Name-only candidates are never returned as matches: two women called Sunita
 * in different villages are not the same person.
 */
export function matchPatients(
  patients: readonly Patient[],
  input: PatientInput,
): PatientMatch {
  const candidates = patients.filter((patient) => matchedIdentity(patient, input));
  if (candidates.length === 0) return { kind: "none", patients: [] };

  const narrowed = candidates.filter((patient) => guardianMatches(patient, input));
  if (narrowed.length === 1) return { kind: "one", patients: narrowed };
  if (narrowed.length > 1) {
    return {
      kind: "ambiguous",
      patients: narrowed,
      question: narrowed.map(question).join(" / "),
    };
  }

  // The same name/village with a different guardian is an ambiguity, not a
  // merge: the worker must pick the person or create a new one.
  return {
    kind: "ambiguous",
    patients: candidates,
    question: candidates.map(question).join(" / "),
  };
}

/** Sparse by design: optional anchors are absent, not stored as null placeholders. */
export function createPatient(
  input: PatientInput,
  workerId: string,
  now: string = new Date().toISOString(),
  id: string = `patient_${Math.random().toString(36).slice(2, 10)}`,
): Patient | null {
  const name = text(input.name);
  const village = text(input.village);
  if (!name || !village) return null;
  const lmp = text(input.lmp_date);
  const visitDate = now.slice(0, 10);
  const age = number(input.baby_age_days);
  const birthWeight = number(input.birth_weight_kg);
  const patient: Patient = {
    id,
    worker_id: workerId,
    name,
    phonetic_key: phoneticKey(name),
    village,
    active_track: input.active_track ?? "GENERAL",
    created_at: now,
    updated_at: now,
  };
  if (text(input.guardian_name)) patient.guardian_name = text(input.guardian_name)!;
  if (text(input.tola_address)) patient.tola_address = text(input.tola_address)!;
  if (text(input.phone)) patient.phone = text(input.phone)!;
  if (text(input.rch_id)) patient.rch_id = text(input.rch_id)!;
  if (lmp) {
    patient.lmp_date = lmp;
    const edd = eddFromLmp(lmp);
    if (edd) patient.edd = edd;
  }
  if (age !== null) {
    const dob = dobFromAge(visitDate, age);
    if (dob) patient.dob = dob;
  }
  if (birthWeight !== null) {
    patient.birth_weight_kg = birthWeight;
    patient.low_birth_weight = birthWeight < 2.5;
  }
  if (text(input.delivery_place)) patient.delivery_place = text(input.delivery_place)!;
  return patient;
}

/**
 * Merge new anchors into an existing patient without inventing missing values.
 * A newly spoken LMP replaces the old one and recomputes EDD; an old anchor is
 * kept when the new visit is sparse.
 */
export function mergePatient(
  patient: Patient,
  input: PatientInput,
  now: string = new Date().toISOString(),
): Patient {
  const next: Patient = { ...patient, updated_at: now };
  const lmp = text(input.lmp_date);
  if (lmp) {
    next.lmp_date = lmp;
    const edd = eddFromLmp(lmp);
    if (edd) next.edd = edd;
  }
  const age = number(input.baby_age_days);
  if (age !== null) {
    const dob = dobFromAge(now.slice(0, 10), age);
    if (dob) next.dob = dob;
  }
  const weight = number(input.birth_weight_kg);
  if (weight !== null) {
    next.birth_weight_kg = weight;
    next.low_birth_weight = weight < 2.5;
  }
  if (text(input.guardian_name)) next.guardian_name = text(input.guardian_name)!;
  if (text(input.tola_address)) next.tola_address = text(input.tola_address)!;
  if (text(input.phone)) next.phone = text(input.phone)!;
  if (text(input.rch_id)) next.rch_id = text(input.rch_id)!;
  if (text(input.delivery_place)) next.delivery_place = text(input.delivery_place)!;
  if (input.active_track) next.active_track = input.active_track;
  return next;
}

export function findForInput(
  patients: readonly Patient[],
  input: PatientInput,
  workerId: string,
): PatientMatch {
  return matchPatients(
    patients.filter((patient) => patient.worker_id === workerId),
    input,
  );
}

/** Migrate old records into patients once, always scoped to the first profile. */
export function migratePatients(
  records: readonly VisitRecord[],
  workerId: string,
  now: string = new Date().toISOString(),
): { patients: Patient[]; byRecord: Map<string, string> } {
  const patients: Patient[] = [];
  const byRecord = new Map<string, string>();
  for (const record of [...records].sort((a, b) => a.saved_at.localeCompare(b.saved_at))) {
    const input = inputFromVisit(record);
    // During a one-time migration, a later record may be the first one to
    // contain the guardian. Match on the two required identity parts and fill
    // the guardian in; only a genuinely ambiguous name/village creates a new
    // patient.
    const migrationInput = { ...input, guardian_name: null };
    const match = matchPatients(
      patients.filter((patient) => patient.worker_id === workerId),
      migrationInput,
    );
    if (match.kind === "one") {
      const current = match.patients[0]!;
      const updated = mergePatient(current, input, now);
      const index = patients.findIndex((patient) => patient.id === current.id);
      patients[index] = updated;
      byRecord.set(record.id, updated.id);
      continue;
    }
    const created = createPatient(input, workerId, record.saved_at);
    if (created) {
      patients.push(created);
      byRecord.set(record.id, created.id);
    }
  }
  return { patients, byRecord };
}

/* ------------------------------------------------------------------ */
/* IndexedDB, separate from the visit database so a version bump cannot */
/* make old records unreadable. Tests use the memory implementation.    */
/* ------------------------------------------------------------------ */

const DB_NAME = "asha-voice-patients";
const STORE = "patients";

export interface PatientStore {
  save(patient: Patient): Promise<void>;
  all(workerId: string): Promise<Patient[]>;
  get(id: string): Promise<Patient | undefined>;
  remove(id: string): Promise<void>;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) {
        database.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("cannot open patients"));
  });
}

export function createIndexedDbPatientStore(): PatientStore {
  let database: Promise<IDBDatabase> | null = null;
  const db = () => (database ??= open());
  return {
    async save(patient) {
      const handle = await db();
      await new Promise<void>((resolve, reject) => {
        const request = handle
          .transaction([STORE], "readwrite")
          .objectStore(STORE)
          .put(patient);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    },
    async all(workerId) {
      const handle = await db();
      const rows = await new Promise<Patient[]>((resolve, reject) => {
        const request = handle
          .transaction([STORE], "readonly")
          .objectStore(STORE)
          .getAll();
        request.onsuccess = () => resolve(request.result as Patient[]);
        request.onerror = () => reject(request.error);
      });
      return rows.filter((patient) => patient.worker_id === workerId);
    },
    async get(id) {
      const handle = await db();
      return new Promise<Patient | undefined>((resolve, reject) => {
        const request = handle
          .transaction([STORE], "readonly")
          .objectStore(STORE)
          .get(id);
        request.onsuccess = () => resolve(request.result as Patient | undefined);
        request.onerror = () => reject(request.error);
      });
    },
    async remove(id) {
      const handle = await db();
      await new Promise<void>((resolve, reject) => {
        const request = handle
          .transaction([STORE], "readwrite")
          .objectStore(STORE)
          .delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    },
  };
}

export function createMemoryPatientStore(initial: Patient[] = []): PatientStore {
  const rows = new Map(initial.map((patient) => [patient.id, { ...patient }]));
  return {
    async save(patient) {
      rows.set(patient.id, { ...patient });
    },
    async all(workerId) {
      return [...rows.values()]
        .filter((patient) => patient.worker_id === workerId)
        .map((patient) => ({ ...patient }));
    },
    async get(id) {
      const patient = rows.get(id);
      return patient ? { ...patient } : undefined;
    },
    async remove(id) {
      rows.delete(id);
    },
  };
}

const WORKER_KEY = "asha-voice-worker-id";

/**
 * A device-local worker key, not a login. It scopes the patient cache to this
 * browser profile without collecting a name, phone or RCH ID.
 */
export function getWorkerId(): string {
  if (typeof localStorage !== "undefined") {
    const existing = localStorage.getItem(WORKER_KEY);
    if (existing) return existing;
    const created =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `worker-${crypto.randomUUID()}`
        : `worker-${Date.now().toString(36)}`;
    localStorage.setItem(WORKER_KEY, created);
    return created;
  }
  return "worker-local";
}

let fallback: PatientStore | null = null;

export function getPatientStore(): PatientStore {
  if (typeof indexedDB === "undefined") {
    fallback ??= createMemoryPatientStore();
    return fallback;
  }
  return createIndexedDbPatientStore();
}
