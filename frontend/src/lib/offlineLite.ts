/**
 * WF-F2: a deliberately tiny, digit-only fallback.
 *
 * This is not a second extraction engine. It only recognises six measurements
 * when the API is unreachable, forces every result amber with `offline_lite`, and
 * requires a read-back. A later server response replaces those values.
 */

import type {
  ExtractResponse,
  FieldOut,
  Lang,
  ReadbackOut,
} from "../api/types";
export const OFFLINE_LITE_FIELDS = [
  "bp",
  "weight_kg",
  "temp_c",
  "baby_age_days",
  "hb_level",
  "pregnancy_months",
] as const;

export function isOfflineLiteField(name: string): boolean {
  return (OFFLINE_LITE_FIELDS as readonly string[]).includes(name);
}

interface Match {
  name: string;
  value: unknown;
  display: string;
  label_en: string;
  label_hinglish: string;
  unit: string;
}

function bp(text: string): Match | null {
  const labelled = text.match(
    /\b(?:bp|blood\s*pressure)\s*(?:is|hai|:)?\s*(\d{2,3})\s*(?:\/|by|over|-)\s*(\d{2,3})\b/i,
  );
  const slash = text.match(/\b(\d{2,3})\s*\/\s*(\d{2,3})\b/);
  const match = labelled ?? slash;
  if (!match) return null;
  const sys = Number(match[1]);
  const dia = Number(match[2]);
  if (sys < 60 || sys > 260 || dia < 30 || dia > 160 || sys <= dia) return null;
  return {
    name: "bp",
    value: { sys, dia },
    display: `${sys}/${dia}`,
    label_en: "Blood pressure",
    label_hinglish: "BP",
    unit: "mmHg",
  };
}

function weight(text: string): Match | null {
  const match =
    text.match(
      /\b(?:weight|wajan|vajan|kilo|kg)\s*(?:is|hai|:)?\s*(\d{1,3}(?:\.\d+)?)\b/i,
    ) ?? text.match(/\b(\d{1,3}(?:\.\d+)?)\s*(?:kg|kilo)\b/i);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0 || value > 300) return null;
  return {
    name: "weight_kg",
    value,
    display: `${value} kg`,
    label_en: "Weight",
    label_hinglish: "Wajan",
    unit: "kg",
  };
}

function temperature(text: string): Match | null {
  const match = text.match(
    /\b(?:temp|temperature|fever|bukhar)\s*(?:is|hai|:)?\s*(\d{2,3}(?:\.\d+)?)\b/i,
  );
  if (!match) return null;
  const raw = Number(match[1]);
  if (!Number.isFinite(raw)) return null;
  // Same conservative conversion as the keypad and server: unitless 90-111 is F.
  let celsius = raw;
  if (raw >= 90 && raw <= 111) celsius = ((raw - 32) * 5) / 9;
  celsius = Math.round(celsius * 10) / 10;
  if (celsius < 32 || celsius > 44) return null;
  return {
    name: "temp_c",
    value: celsius,
    display: `${celsius}°C`,
    label_en: "Temperature",
    label_hinglish: "Bukhar (temp)",
    unit: "°C",
  };
}

function babyAge(text: string): Match | null {
  const match =
    text.match(
      /\b(?:baby|bacche|baccha|newborn)\D{0,15}?(\d{1,3})\s*(?:days?|din)\b/i,
    ) ?? text.match(/\b(\d{1,3})\s*(?:days?|din)\s*(?:old|ka)\b/i);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isInteger(value) || value < 0 || value > 60) return null;
  return {
    name: "baby_age_days",
    value,
    display: String(value),
    label_en: "Baby age",
    label_hinglish: "Bacche ki umar",
    unit: "days",
  };
}

function haemoglobin(text: string): Match | null {
  const match = text.match(
    /\b(?:hb|haemoglobin|hemoglobin)\s*(?:is|hai|:)?\s*(\d{1,2}(?:\.\d+)?)\b/i,
  );
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value < 3 || value > 18) return null;
  return {
    name: "hb_level",
    value,
    display: `${value} g/dL`,
    label_en: "Haemoglobin",
    label_hinglish: "Hb",
    unit: "g/dL",
  };
}

function pregnancyMonths(text: string): Match | null {
  const match =
    text.match(
      /\b(?:pregnan\w*|garbh|mahine|months?)\D{0,12}?(\d{1,2})\b/i,
    ) ?? text.match(/\b(\d{1,2})\s*(?:months?|mahine)\b/i);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isInteger(value) || value < 1 || value > 10) return null;
  return {
    name: "pregnancy_months",
    value,
    display: String(value),
    label_en: "Pregnancy months",
    label_hinglish: "Pregnancy mahine",
    unit: "months",
  };
}

function readbackFor(match: Match, priority: number): ReadbackOut {
  return {
    field: match.name,
    prompt_hinglish: `${match.label_hinglish} {display}, sahi hai?`,
    prompt_en: `Was the ${match.label_en.toLowerCase()} {display}?`,
    priority,
  };
}

export function extractOfflineLite(raw: string): ExtractResponse | null {
  const text = raw.trim();
  if (!text) return null;

  const matches = [
    bp(text),
    weight(text),
    temperature(text),
    babyAge(text),
    haemoglobin(text),
    pregnancyMonths(text),
  ].filter((entry): entry is Match => entry !== null);

  if (matches.length === 0) return null;

  const fields: FieldOut[] = matches.map((match) => ({
    name: match.name,
    label_en: match.label_en,
    label_hinglish: match.label_hinglish,
    unit: match.unit,
    value: match.value,
    display: match.display,
    confidence: 0.5,
    status: "amber",
    reasons: ["offline_lite"],
    needs_readback: true,
  }));

  return {
    normalized_transcript: text,
    fields,
    readback_plan: matches.map((match, index) => readbackFor(match, index)),
    danger_alerts: [],
    meta: {
      visit_kind: "general",
      readback_cap: matches.length,
      thresholds: { green: 0.8, amber: 0.5 },
      engine: "offline_lite",
      llm_status: "disabled",
    },
  };
}

/**
 * A server response replaces offline-lite values and their reasons. Local fields
 * the server did not return are kept, but each name appears once.
 */
export function mergeServerExtraction(
  local: Pick<ExtractResponse, "fields" | "readback_plan">,
  server: ExtractResponse,
): ExtractResponse {
  const serverNames = new Set(server.fields.map((field) => field.name));
  const keptLocal = local.fields.filter(
    (field) => isOfflineLiteField(field.name) && !serverNames.has(field.name),
  );
  return {
    ...server,
    fields: [...server.fields, ...keptLocal],
    readback_plan: [
      ...server.readback_plan,
      ...local.readback_plan.filter(
        (question) =>
          isOfflineLiteField(question.field) &&
          !server.readback_plan.some((entry) => entry.field === question.field),
      ),
    ],
  };
}

/** The language only labels the UI notice; the fallback itself is language-neutral. */
export function offlineLiteNotice(lang: Lang): string {
  if (lang === "en") {
    return "Offline, limited: only BP, weight, temperature, baby age, Hb and pregnancy months were read here. Check every value.";
  }
  if (lang === "hi") {
    return "ऑफ़लाइन, सीमित: यहाँ सिर्फ़ BP, वज़न, तापमान, बच्चे की उम्र, Hb और गर्भावस्था के महीने पढ़े गए। हर value जाँचें।";
  }
  return "Offline, limited: yahan sirf BP, weight, temperature, baby age, Hb aur pregnancy months padhe gaye. Har value check karein.";
}
