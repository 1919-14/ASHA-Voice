/**
 * Offline fixtures for UI development.
 *
 * These are only returned when the build sets VITE_USE_MOCKS=true. The default
 * build always calls the real API, so no screen can show invented data by accident.
 *
 * The values below were copied from real responses of the backend for the three
 * sample utterances, not made up.
 */

import type { AnswerRequest, AnswerResponse, ExtractRequest, ExtractResponse } from "../api/types";

const EMPTY: ExtractResponse = {
  normalized_transcript: "",
  fields: [],
  readback_plan: [],
  danger_alerts: [],
  meta: { visit_kind: "general", readback_cap: 4, thresholds: { green: 0.85, amber: 0.6 } },
};

const SAMPLE_A: ExtractResponse = {
  normalized_transcript: "sunita 7 mahine bp 150/100 headache hai gaon rampur",
  fields: [
    {
      name: "name",
      value: "Sunita",
      display: "Sunita",
      confidence: 0.933,
      status: "green",
      reasons: ["single_asr_alternative"],
      needs_readback: false,
    },
    {
      name: "village",
      value: "Rampur",
      display: "Rampur",
      confidence: 0.933,
      status: "green",
      reasons: ["single_asr_alternative"],
      needs_readback: false,
    },
    {
      name: "pregnancy_months",
      value: 7,
      display: "7",
      confidence: 0.933,
      status: "green",
      reasons: ["single_asr_alternative"],
      needs_readback: false,
    },
    {
      name: "bp",
      value: { sys: 150, dia: 100 },
      display: "150/100",
      confidence: 0.84,
      status: "amber",
      reasons: ["single_asr_alternative", "numeral_penalty"],
      needs_readback: true,
    },
    {
      name: "symptoms",
      value: ["headache"],
      display: "headache",
      confidence: 0.933,
      status: "green",
      reasons: ["single_asr_alternative"],
      needs_readback: false,
    },
  ],
  readback_plan: [
    {
      field: "bp",
      prompt_hinglish: "BP 150 by 100, sahi hai?",
      prompt_en: "Was the blood pressure 150 over 100?",
      priority: 1,
    },
  ],
  danger_alerts: [
    {
      rule_id: "preg_high_bp_headache",
      message_hinglish:
        "Khatre ka sanket ho sakta hai. Kripya protocol ke anusaar refer karne par vichar karein.",
      message_en: "Possible danger sign. Please consider referral as per protocol.",
      matched_fields: ["bp", "symptoms"],
      reviewed_by_clinician: false,
    },
  ],
  meta: { visit_kind: "antenatal", readback_cap: 4, thresholds: { green: 0.85, amber: 0.6 } },
};

const SAMPLE_B: ExtractResponse = {
  normalized_transcript: "meena ka bachcha 10 din ka not_feeding fever hai",
  fields: [
    {
      name: "name",
      value: "Meena",
      display: "Meena",
      confidence: 0.933,
      status: "green",
      reasons: ["single_asr_alternative"],
      needs_readback: false,
    },
    {
      name: "baby_age_days",
      value: 10,
      display: "10",
      confidence: 0.84,
      status: "amber",
      reasons: ["single_asr_alternative", "numeral_penalty"],
      needs_readback: true,
    },
    {
      name: "symptoms",
      value: ["not_feeding", "fever"],
      display: "not_feeding, fever",
      confidence: 0.933,
      status: "green",
      reasons: ["single_asr_alternative"],
      needs_readback: false,
    },
  ],
  readback_plan: [
    {
      field: "baby_age_days",
      prompt_hinglish: "10 din ka bachcha, sahi hai?",
      prompt_en: "Is the baby 10 days old?",
      priority: 1,
    },
  ],
  danger_alerts: [
    {
      rule_id: "newborn_not_feeding_fever",
      message_hinglish:
        "Khatre ka sanket ho sakta hai. Kripya protocol ke anusaar refer karne par vichar karein.",
      message_en: "Possible danger sign. Please consider referral as per protocol.",
      matched_fields: ["symptoms"],
      reviewed_by_clinician: false,
    },
  ],
  meta: { visit_kind: "newborn", readback_cap: 4, thresholds: { green: 0.85, amber: 0.6 } },
};

const SAMPLE_C: ExtractResponse = {
  normalized_transcript: "kavita 6 mahine bp 120/80 weight 55 kilo",
  fields: [
    {
      name: "name",
      value: "Kavita",
      display: "Kavita",
      confidence: 0.933,
      status: "green",
      reasons: ["single_asr_alternative"],
      needs_readback: false,
    },
    {
      name: "pregnancy_months",
      value: 6,
      display: "6",
      confidence: 0.933,
      status: "green",
      reasons: ["single_asr_alternative"],
      needs_readback: false,
    },
    {
      name: "bp",
      value: { sys: 120, dia: 80 },
      display: "120/80",
      confidence: 0.84,
      status: "amber",
      reasons: ["single_asr_alternative", "numeral_penalty"],
      needs_readback: true,
    },
    {
      name: "weight_kg",
      value: 55,
      display: "55",
      confidence: 0.84,
      status: "amber",
      reasons: ["single_asr_alternative", "numeral_penalty"],
      needs_readback: true,
    },
  ],
  readback_plan: [
    {
      field: "bp",
      prompt_hinglish: "BP 120 by 80, sahi hai?",
      prompt_en: "Was the blood pressure 120 over 80?",
      priority: 1,
    },
    {
      field: "weight_kg",
      prompt_hinglish: "Vajan 55 kilo, sahi hai?",
      prompt_en: "Was the weight 55 kilos?",
      priority: 2,
    },
  ],
  danger_alerts: [],
  meta: { visit_kind: "antenatal", readback_cap: 4, thresholds: { green: 0.85, amber: 0.6 } },
};

export function mockExtract(request: ExtractRequest): ExtractResponse {
  const text = request.transcript.toLowerCase();
  if (text.includes("sunita")) return SAMPLE_A;
  if (text.includes("meena")) return SAMPLE_B;
  if (text.includes("kavita")) return SAMPLE_C;
  return { ...EMPTY, normalized_transcript: text.trim() };
}

export function mockAnswer(request: AnswerRequest): AnswerResponse {
  const text = request.utterance.toLowerCase();
  if (/haan|sahi|theek|yes|ji/.test(text)) {
    return { intent: "confirm", value: null, display: null };
  }
  if (/nahi|galat|no/.test(text)) {
    return { intent: "reject", value: null, display: null };
  }
  return { intent: "unclear", value: null, display: null };
}
