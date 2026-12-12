/**
 * The full manual form shown after extraction (WF-C3).
 *
 * The form is track-aware and deliberately boring: every known field for the
 * visit is visible, extracted values are prefilled, and untouched fields stay
 * blank. It writes through the same review field path, so the read-back and
 * danger re-check still run before saving.
 */

import { isoToday, type FieldOut, type Lang } from "../api/types";
import { isIsoDate } from "./dates";
import { parseCorrection } from "./corrections";
import { parseTemperature } from "./temperature";

export type ManualFieldType =
  | "text"
  | "number"
  | "date"
  | "bp"
  | "temperature"
  | "select"
  | "multiselect";

export interface ManualOption {
  value: string;
  labelEn: string;
  labelHinglish: string;
}

export interface ManualField {
  name: string;
  labelEn: string;
  labelHinglish: string;
  type: ManualFieldType;
  options?: ManualOption[];
  hintEn?: string;
  hintHinglish?: string;
}

export interface ManualDraft {
  text: Record<string, string>;
  selected: Record<string, string[]>;
}

export interface ManualEntry {
  name: string;
  value: unknown;
  display: string;
}

const SYMPTOMS: ManualOption[] = [
  { value: "headache", labelEn: "Headache", labelHinglish: "Sar dard" },
  { value: "fever", labelEn: "Fever", labelHinglish: "Bukhar" },
  { value: "not_feeding", labelEn: "Not feeding", labelHinglish: "Doodh nahi" },
  { value: "bleeding", labelEn: "Bleeding", labelHinglish: "Khoon" },
  { value: "fast_breathing", labelEn: "Fast breathing", labelHinglish: "Saans tez" },
  { value: "vomiting", labelEn: "Vomiting", labelHinglish: "Ulti" },
  { value: "swelling", labelEn: "Swelling", labelHinglish: "Sujan" },
  { value: "dizziness", labelEn: "Dizziness", labelHinglish: "Chakkar" },
  { value: "blurred_vision", labelEn: "Blurred vision", labelHinglish: "Dhundhla dikhna" },
];

const CONDITIONS: ManualOption[] = [
  { value: "diabetes", labelEn: "Diabetes", labelHinglish: "Sugar" },
  { value: "hypertension", labelEn: "High blood pressure", labelHinglish: "BP" },
  { value: "thyroid", labelEn: "Thyroid", labelHinglish: "Thyroid" },
  { value: "stroke", labelEn: "Stroke", labelHinglish: "Lakwa" },
  { value: "heart_attack", labelEn: "Heart attack", labelHinglish: "Dil ka daura" },
  { value: "heart_disease", labelEn: "Heart disease", labelHinglish: "Dil ki bimari" },
  { value: "malaria", labelEn: "Malaria", labelHinglish: "Malaria" },
  { value: "typhoid", labelEn: "Typhoid", labelHinglish: "Typhoid" },
  { value: "tuberculosis", labelEn: "Tuberculosis", labelHinglish: "TB" },
  { value: "asthma", labelEn: "Asthma", labelHinglish: "Dama" },
  { value: "epilepsy", labelEn: "Epilepsy", labelHinglish: "Mirgi" },
  { value: "anemia", labelEn: "Anemia", labelHinglish: "Khoon ki kami" },
  { value: "ckd", labelEn: "Kidney disease", labelHinglish: "Kidney ki bimari" },
  { value: "arthritis", labelEn: "Arthritis", labelHinglish: "Gathiya" },
  { value: "cancer", labelEn: "Cancer", labelHinglish: "Cancer" },
];

const PROCEDURES: ManualOption[] = [
  { value: "angioplasty", labelEn: "Angioplasty", labelHinglish: "Angioplasty" },
  { value: "bypass", labelEn: "Bypass", labelHinglish: "Bypass" },
  { value: "stent", labelEn: "Stent", labelHinglish: "Stent" },
  { value: "dialysis", labelEn: "Dialysis", labelHinglish: "Dialysis" },
  { value: "cesarean", labelEn: "C-section", labelHinglish: "C-section" },
  { value: "hysterectomy", labelEn: "Hysterectomy", labelHinglish: "Hysterectomy" },
  { value: "transplant", labelEn: "Transplant", labelHinglish: "Transplant" },
  { value: "surgery", labelEn: "Operation", labelHinglish: "Operation" },
];

const MEDICATIONS: ManualOption[] = [
  { value: "metformin", labelEn: "Metformin", labelHinglish: "Metformin" },
  { value: "insulin", labelEn: "Insulin", labelHinglish: "Insulin" },
  { value: "amlodipine", labelEn: "Amlodipine", labelHinglish: "Amlodipine" },
  { value: "atenolol", labelEn: "Atenolol", labelHinglish: "Atenolol" },
  { value: "levothyroxine", labelEn: "Thyroxine", labelHinglish: "Thyroxine" },
  { value: "iron_folic", labelEn: "Iron tablet", labelHinglish: "Iron ki goli" },
  { value: "aspirin", labelEn: "Aspirin", labelHinglish: "Aspirin" },
  { value: "statin", labelEn: "Statin", labelHinglish: "Statin" },
];

const COMMON: ManualField[] = [
  { name: "name", labelEn: "Name", labelHinglish: "Naam", type: "text" },
  { name: "guardian_name", labelEn: "Guardian", labelHinglish: "Guardian", type: "text" },
  { name: "tola_address", labelEn: "Tola / mohalla", labelHinglish: "Tola / mohalla", type: "text" },
  { name: "village", labelEn: "Village", labelHinglish: "Gaon", type: "text" },
  { name: "phone", labelEn: "Phone", labelHinglish: "Phone", type: "text" },
  { name: "rch_id", labelEn: "RCH ID", labelHinglish: "RCH ID", type: "text" },
  {
    name: "visit_type",
    labelEn: "Visit type",
    labelHinglish: "Visit type",
    type: "select",
    options: [
      { value: "anc", labelEn: "ANC", labelHinglish: "ANC" },
      { value: "antenatal", labelEn: "Antenatal", labelHinglish: "Antenatal" },
      { value: "postnatal", labelEn: "Postnatal", labelHinglish: "Postnatal" },
      { value: "immunisation", labelEn: "Immunisation", labelHinglish: "Teekakaaran" },
    ],
  },
];

const ANC: ManualField[] = [
  { name: "lmp_date", labelEn: "LMP date", labelHinglish: "LMP date", type: "date" },
  { name: "pregnancy_months", labelEn: "Pregnancy (months)", labelHinglish: "Mahine", type: "number" },
  { name: "pregnancy_weeks", labelEn: "Pregnancy (weeks)", labelHinglish: "Hafte", type: "number" },
  { name: "anc_visit_no", labelEn: "ANC visit number", labelHinglish: "ANC visit number", type: "number" },
  { name: "bp", labelEn: "Blood pressure", labelHinglish: "BP", type: "bp", hintEn: "e.g. 120/80", hintHinglish: "jaise 120/80" },
  { name: "weight_kg", labelEn: "Weight (kg)", labelHinglish: "Vajan (kg)", type: "number" },
  { name: "hb_level", labelEn: "Haemoglobin (g/dL)", labelHinglish: "Hb (g/dL)", type: "number" },
  { name: "blood_sugar", labelEn: "Blood sugar", labelHinglish: "Sugar", type: "number" },
  { name: "ifa_tablets", labelEn: "IFA tablets", labelHinglish: "IFA goli", type: "number" },
  { name: "tt_dose", labelEn: "TT dose", labelHinglish: "TT dose", type: "number" },
];

const HBNC: ManualField[] = [
  { name: "baby_age_days", labelEn: "Baby age (days)", labelHinglish: "Bachche ki umar (din)", type: "number" },
  { name: "hbnc_day", labelEn: "HBNC day", labelHinglish: "HBNC din", type: "number" },
  { name: "baby_weight_kg", labelEn: "Baby weight (kg)", labelHinglish: "Bachche ka vajan (kg)", type: "number" },
  { name: "temp_c", labelEn: "Temperature", labelHinglish: "Bukhar (temp)", type: "temperature", hintEn: "°C or °F", hintHinglish: "°C ya °F" },
  { name: "breathing_rate", labelEn: "Breathing rate", labelHinglish: "Saans ki gati", type: "number" },
  {
    name: "cord_condition",
    labelEn: "Cord condition",
    labelHinglish: "Naabhi ki haalat",
    type: "select",
    options: [
      { value: "normal", labelEn: "Normal", labelHinglish: "Normal" },
      { value: "pus", labelEn: "Pus", labelHinglish: "Pus" },
      { value: "redness", labelEn: "Redness", labelHinglish: "Laal" },
    ],
  },
  {
    name: "breastfeeding",
    labelEn: "Breastfeeding",
    labelHinglish: "Doodh pilana",
    type: "select",
    options: [
      { value: "yes", labelEn: "Yes", labelHinglish: "Haan" },
      { value: "no", labelEn: "No", labelHinglish: "Nahi" },
    ],
  },
  { name: "vaccines_given", labelEn: "Vaccines given", labelHinglish: "Teeke", type: "multiselect", options: [
    { value: "BCG", labelEn: "BCG", labelHinglish: "BCG" },
    { value: "OPV", labelEn: "OPV", labelHinglish: "OPV" },
    { value: "Hep B", labelEn: "Hep B", labelHinglish: "Hep B" },
    { value: "Measles", labelEn: "Measles", labelHinglish: "Measles" },
  ] },
];

const GENERAL: ManualField[] = [
  { name: "bp", labelEn: "Blood pressure", labelHinglish: "BP", type: "bp", hintEn: "e.g. 120/80", hintHinglish: "jaise 120/80" },
  { name: "weight_kg", labelEn: "Weight (kg)", labelHinglish: "Vajan (kg)", type: "number" },
  { name: "blood_sugar", labelEn: "Blood sugar", labelHinglish: "Sugar", type: "number" },
  { name: "temp_c", labelEn: "Temperature", labelHinglish: "Bukhar (temp)", type: "temperature", hintEn: "°C or °F", hintHinglish: "°C ya °F" },
  { name: "heart_rate", labelEn: "Heart rate", labelHinglish: "Dhadkan", type: "number" },
  { name: "spo2", labelEn: "Oxygen (SpO2)", labelHinglish: "Oxygen (SpO2)", type: "number" },
  { name: "respiratory_rate", labelEn: "Breathing rate", labelHinglish: "Saans ki gati", type: "number" },
  { name: "cough_days", labelEn: "Cough (days)", labelHinglish: "Khansi (din)", type: "number" },
  { name: "referred_to", labelEn: "Referred to", labelHinglish: "Kahan refer kiya", type: "text" },
];

const SHARED_TAIL: ManualField[] = [
  { name: "symptoms", labelEn: "Symptoms", labelHinglish: "Lakshan", type: "multiselect", options: SYMPTOMS },
  { name: "conditions", labelEn: "Known conditions", labelHinglish: "Purani bimari", type: "multiselect", options: CONDITIONS },
  { name: "procedures", labelEn: "Procedures", labelHinglish: "Operation / procedure", type: "multiselect", options: PROCEDURES },
  { name: "medications", labelEn: "Medicines", labelHinglish: "Dawa", type: "multiselect", options: MEDICATIONS },
  { name: "next_visit", labelEn: "Next visit date", labelHinglish: "Agli visit ki tareekh", type: "date" },
];

export function trackForVisitKind(visitKind: string): "ANC" | "HBNC" | "GENERAL" {
  if (visitKind === "antenatal") return "ANC";
  if (visitKind === "newborn") return "HBNC";
  return "GENERAL";
}

/** Every visible field for this track, with shared fields last. */
export function manualFieldsFor(
  visitKind: string,
  extracted: readonly FieldOut[] = [],
): ManualField[] {
  const track = trackForVisitKind(visitKind);
  const trackFields = track === "ANC" ? ANC : track === "HBNC" ? HBNC : GENERAL;
  const known = new Set([...COMMON, ...trackFields, ...SHARED_TAIL].map((field) => field.name));
  const extras: ManualField[] = extracted
    .filter((field) => !known.has(field.name))
    .map((field) => ({
      name: field.name,
      labelEn: field.label_en || field.name,
      labelHinglish: field.label_hinglish || field.name,
      type: typeof field.value === "number" ? "number" : "text",
    }));
  return [...COMMON, ...trackFields, ...extras, ...SHARED_TAIL];
}

function displayForOption(field: ManualField, values: string[], lang: Lang): string {
  return values
    .map((value) => {
      const option = field.options?.find((entry) => entry.value === value);
      if (!option) return value;
      return lang === "en" ? option.labelEn : option.labelHinglish;
    })
    .join(", ");
}

export function initialManualDraft(
  fields: readonly { field: FieldOut; value: unknown; display: string }[],
  conditionsActive: readonly string[],
): ManualDraft {
  const text: Record<string, string> = {};
  const selected: Record<string, string[]> = {};
  for (const entry of fields) {
    const { name } = entry.field;
    if (name === "bp" && entry.value && typeof entry.value === "object") {
      const bp = entry.value as { sys?: unknown; dia?: unknown };
      if (bp.sys !== undefined && bp.dia !== undefined) text.bp = `${bp.sys}/${bp.dia}`;
      continue;
    }
    if (
      name === "symptoms" ||
      name === "conditions" ||
      name === "procedures" ||
      name === "medications" ||
      name === "vaccines_given"
    ) {
      const values = Array.isArray(entry.value)
        ? entry.value.map(String)
        : entry.display
            ? entry.display.split(",").map((part) => part.trim()).filter(Boolean)
            : [];
      selected[name] = values;
      continue;
    }
    if (entry.value !== null && entry.value !== undefined) text[name] = entry.display;
  }
  if (!selected.conditions && conditionsActive.length > 0) {
    selected.conditions = [...conditionsActive];
  }
  return { text, selected };
}

export function parseManualDraft(
  fields: readonly ManualField[],
  draft: ManualDraft,
  lang: Lang,
): { entries: ManualEntry[]; errors: string[] } {
  const entries: ManualEntry[] = [];
  const errors: string[] = [];
  for (const field of fields) {
    if (field.type === "multiselect") {
      const values = draft.selected[field.name] ?? [];
      if (values.length === 0) continue;
      entries.push({
        name: field.name,
        value: values,
        display: displayForOption(field, values, lang),
      });
      continue;
    }
    const raw = (draft.text[field.name] ?? "").trim();
    if (!raw) continue;

    if (field.type === "date") {
      if (!isIsoDate(raw) || (field.name === "next_visit" && raw < isoToday())) {
        errors.push(field.name);
        continue;
      }
      entries.push({ name: field.name, value: raw, display: raw });
      continue;
    }
    if (field.type === "bp") {
      const parsed = parseCorrection("bp", raw);
      if (!parsed) {
        errors.push(field.name);
        continue;
      }
      entries.push({ name: field.name, value: parsed.value, display: parsed.display });
      continue;
    }
    if (field.type === "temperature") {
      const parsed = parseTemperature(raw);
      if (!parsed) {
        errors.push(field.name);
        continue;
      }
      entries.push({ name: field.name, value: parsed.value, display: parsed.display });
      continue;
    }
    if (field.type === "number") {
      const numeric = raw.replace(/[^0-9.]/g, "");
      const number = Number(numeric);
      if (!numeric || !Number.isFinite(number)) {
        errors.push(field.name);
        continue;
      }
      entries.push({ name: field.name, value: number, display: String(number) });
      continue;
    }
    if (field.type === "select") {
      const option = field.options?.find((entry) => entry.value === raw);
      if (!option) {
        errors.push(field.name);
        continue;
      }
      entries.push({
        name: field.name,
        value: option.value,
        display: lang === "en" ? option.labelEn : option.labelHinglish,
      });
      continue;
    }
    entries.push({ name: field.name, value: raw, display: raw });
  }
  return { entries, errors };
}
