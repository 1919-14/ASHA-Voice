import { describe, expect, it } from "vitest";

import type { DangerAlert, ExtractResponse, FieldOut, ReadbackOut } from "../api/types";
import { mergeServerExtraction } from "../lib/offlineLite";
import {
  allRedResolved,
  currentField,
  currentReadback,
  initialState,
  visitReducer,
  type VisitAction,
  type VisitState,
} from "./visitMachine";

function field(name: string, over: Partial<FieldOut> = {}): FieldOut {
  return {
    name,
    value: "x",
    display: "x",
    confidence: 0.933,
    status: "amber",
    reasons: [],
    needs_readback: true,
    ...over,
  };
}

function readback(name: string, priority = 1): ReadbackOut {
  return {
    field: name,
    prompt_hinglish: `${name} sahi hai?`,
    prompt_en: `Is ${name} right?`,
    priority,
  };
}

function response(over: Partial<ExtractResponse> = {}): ExtractResponse {
  return {
    normalized_transcript: "sunita 7 mahine bp 150/100",
    fields: [
      field("name", { value: "Sunita", display: "Sunita", status: "green" }),
      field("bp", { value: { sys: 150, dia: 100 }, display: "150/100", status: "amber" }),
    ],
    readback_plan: [readback("bp")],
    danger_alerts: [],
    meta: { visit_kind: "antenatal", readback_cap: 4, thresholds: { green: 0.85, amber: 0.6 } },
    ...over,
  };
}

/** Drive the machine through a list of actions. */
function run(state: VisitState, actions: VisitAction[]): VisitState {
  return actions.reduce(visitReducer, state);
}

const ALERT: DangerAlert = {
  rule_id: "preg_high_bp_headache",
  message_hinglish: "Khatre ka sanket ho sakta hai.",
  message_en: "Possible danger sign.",
  matched_fields: ["bp"],
  reviewed_by_clinician: false,
};

/**
 * The reducer stops at `checking` so the rules can be re-run on the confirmed values;
 * this is the action App dispatches with the result.
 */
function rechecked(state: VisitState, alerts: DangerAlert[] = []): VisitState {
  return visitReducer(state, { type: "DANGER_RECHECKED", alerts });
}

const toReview = (payload: ExtractResponse = response()): VisitState =>
  run(initialState(), [
    { type: "START_LISTENING" },
    { type: "TRANSCRIPT", transcript: "sunita saat mahine", confidence: 0.81 },
    { type: "EXTRACT_SUCCEEDED", response: payload },
  ]);

const toVerifying = (payload: ExtractResponse = response()): VisitState =>
  run(toReview(payload), [{ type: "CONTINUE_REVIEW" }, { type: "PROMPT_SPOKEN" }]);

describe("listening", () => {
  it("starts from idle", () => {
    const next = visitReducer(initialState(), { type: "START_LISTENING" });
    expect(next.phase).toBe("listening");
    expect(next.error).toBeNull();
  });

  it("starts from error, so a retry is possible", () => {
    const errored = run(initialState(), [{ type: "SPEECH_FAILED", reason: "denied" }]);
    expect(errored.phase).toBe("error");
    expect(visitReducer(errored, { type: "START_LISTENING" }).phase).toBe("listening");
  });

  it("ignores a start while already processing", () => {
    const state = run(initialState(), [
      { type: "START_LISTENING" },
      { type: "TRANSCRIPT", transcript: "x" },
    ]);
    expect(visitReducer(state, { type: "START_LISTENING" }).phase).toBe("processing");
  });

  it("shows interim text only while listening", () => {
    const listening = visitReducer(initialState(), { type: "START_LISTENING" });
    expect(visitReducer(listening, { type: "LISTENING_INTERIM", text: "sun" }).interim).toBe("sun");
    expect(
      visitReducer(initialState(), { type: "LISTENING_INTERIM", text: "ignored" }).interim,
    ).toBe("");
  });

  it("moves to processing with the transcript and alternatives", () => {
    const next = run(initialState(), [
      { type: "START_LISTENING" },
      {
        type: "TRANSCRIPT",
        transcript: "  Sunita saat mahine  ",
        alternatives: [{ text: "Sunita saat mahine", confidence: 0.82 }],
        confidence: 0.82,
      },
    ]);
    expect(next.phase).toBe("processing");
    expect(next.transcript).toBe("Sunita saat mahine");
    expect(next.asrConfidence).toBe(0.82);
    expect(next.alternatives).toHaveLength(1);
  });

  it("treats an empty final transcript as no speech", () => {
    const next = run(initialState(), [
      { type: "START_LISTENING" },
      { type: "TRANSCRIPT", transcript: "   " },
    ]);
    expect(next.phase).toBe("error");
    expect(next.error?.reason).toBe("no-speech");
  });

  it("clears listening failures after a usable transcript", () => {
    const failed = run(initialState(), [{ type: "SPEECH_FAILED", reason: "no-speech" }]);
    const recovered = run(failed, [
      { type: "START_LISTENING" },
      { type: "TRANSCRIPT", transcript: "kavita" },
    ]);
    expect(recovered.listeningFailures).toBe(0);
  });
});

describe("listening failures", () => {
  it("shows a retry prompt for the first no-speech", () => {
    const next = visitReducer(initialState(), { type: "SPEECH_FAILED", reason: "no-speech" });
    expect(next.phase).toBe("error");
    expect(next.listeningFailures).toBe(1);
    expect(next.error?.message).toContain("Phone paas");
  });

  it("falls back to idle after two in a row", () => {
    const next = run(initialState(), [
      { type: "SPEECH_FAILED", reason: "no-speech" },
      { type: "SPEECH_FAILED", reason: "no-speech" },
    ]);
    expect(next.phase).toBe("idle");
    expect(next.listeningFailures).toBe(2);
  });

  it("explains a denied microphone instead of blaming the user", () => {
    const next = visitReducer(initialState(), { type: "SPEECH_FAILED", reason: "denied" });
    expect(next.error?.reason).toBe("denied");
    expect(next.error?.message).toMatch(/settings/i);
    expect(next.error?.message).toMatch(/sample|typing/i);
  });

  it("maps an unsupported browser and a network failure to their own reasons", () => {
    expect(
      visitReducer(initialState(), { type: "SPEECH_FAILED", reason: "unsupported" }).error?.reason,
    ).toBe("unsupported");
    expect(
      visitReducer(initialState(), { type: "SPEECH_FAILED", reason: "network" }).error?.reason,
    ).toBe("network");
  });
});

describe("typed fallback", () => {
  it("is accepted from idle", () => {
    const next = visitReducer(initialState(), { type: "SUBMIT_TEXT", transcript: "Kavita" });
    expect(next.phase).toBe("processing");
    expect(next.transcript).toBe("Kavita");
  });

  it("is accepted when the backend or microphone failed", () => {
    const errored = visitReducer(initialState(), { type: "SPEECH_FAILED", reason: "denied" });
    expect(visitReducer(errored, { type: "SUBMIT_TEXT", transcript: "Kavita" }).phase).toBe(
      "processing",
    );
  });

  it("is ignored mid-flow and when empty", () => {
    const reviewing = toReview();
    expect(visitReducer(reviewing, { type: "SUBMIT_TEXT", transcript: "x" }).phase).toBe("review");
    expect(visitReducer(initialState(), { type: "SUBMIT_TEXT", transcript: "  " }).phase).toBe(
      "idle",
    );
  });
});

describe("extraction", () => {
  it("builds the review from the response", () => {
    const next = toReview();
    expect(next.phase).toBe("review");
    expect(next.fields).toHaveLength(2);
    expect(next.plan).toHaveLength(1);
    expect(next.visitKind).toBe("antenatal");
  });

  it("treats green fields as already settled and amber ones as not", () => {
    const next = toReview();
    const name = next.fields.find((entry) => entry.field.name === "name");
    const bp = next.fields.find((entry) => entry.field.name === "bp");
    expect(name?.resolved).toBe(true);
    expect(bp?.resolved).toBe(false);
  });

  it("ignores a response that arrives in the wrong phase", () => {
    const state = visitReducer(initialState(), {
      type: "EXTRACT_SUCCEEDED",
      response: response(),
    });
    expect(state.phase).toBe("idle");
  });

  it("surfaces a server failure and keeps the typed path open", () => {
    const processing = run(initialState(), [
      { type: "START_LISTENING" },
      { type: "TRANSCRIPT", transcript: "sunita" },
    ]);
    const failed = visitReducer(processing, { type: "EXTRACT_FAILED", message: "boom" });
    expect(failed.phase).toBe("error");
    expect(failed.error?.reason).toBe("server");
    expect(failed.error?.message).toMatch(/typing|sample/i);
  });
});

describe("review to verification", () => {
  it("asks the first planned field", () => {
    const next = visitReducer(toReview(), { type: "CONTINUE_REVIEW" });
    expect(next.phase).toBe("verifying");
    expect(next.index).toBe(0);
    expect(next.mode).toBe("speaking");
  });

  it("checks the rules before saving when there is nothing to read back", () => {
    const payload = response({ readback_plan: [], fields: [field("name", { status: "green" })] });
    const checking = visitReducer(toReview(payload), { type: "CONTINUE_REVIEW" });
    expect(checking.phase).toBe("checking");
    expect(rechecked(checking).phase).toBe("saving");
  });

  it("goes to the danger screen when an alert fired and nothing is read back", () => {
    const payload = response({
      readback_plan: [],
      danger_alerts: [
        {
          rule_id: "preg_high_bp_headache",
          message_hinglish: "Khatre ka sanket ho sakta hai.",
          message_en: "Possible danger sign.",
          matched_fields: ["bp"],
          reviewed_by_clinician: false,
        },
      ],
    });
    const checking = visitReducer(toReview(payload), { type: "CONTINUE_REVIEW" });
    expect(checking.phase).toBe("checking");
    expect(rechecked(checking, [ALERT]).phase).toBe("danger");
  });

  it("moves from speaking to awaiting once the prompt is spoken", () => {
    expect(visitReducer(toReview(), { type: "CONTINUE_REVIEW" }).mode).toBe("speaking");
    expect(toVerifying().mode).toBe("awaiting");
  });

  it("a failed answer-by-voice never resets the visit", () => {
    // The owner's bug: tapping "Bolkar batao" and getting no speech sent the app
    // back to the first microphone and lost the record.
    const verifying = toVerifying();
    const still = run(verifying, [
      { type: "SPEECH_FAILED", reason: "no-speech" },
      { type: "SPEECH_FAILED", reason: "no-speech" },
    ]);
    expect(still.phase).toBe("verifying");
    expect(still.fields).toHaveLength(verifying.fields.length);
    expect(still.transcript).toBe(verifying.transcript);
    expect(still.index).toBe(verifying.index);
  });

  it("exposes the current question in both languages", () => {
    const state = toVerifying();
    expect(currentReadback(state)?.field).toBe("bp");
    expect(currentReadback(state)?.prompt_hinglish).toBe("bp sahi hai?");
    expect(currentField(state)?.field.name).toBe("bp");
  });
});

describe("answering the read-back", () => {
  it("accepts a confirmation and finishes when it was the last question", () => {
    const next = visitReducer(toVerifying(), { type: "ANSWER", intent: "confirm" });
    expect(next.phase).toBe("checking");
    expect(rechecked(next).phase).toBe("saving");
    expect(next.fields.every((entry) => entry.status === "green")).toBe(true);
  });

  it("replaces the value on a correction and counts it", () => {
    const next = visitReducer(toVerifying(), {
      type: "ANSWER",
      intent: "correct",
      value: { sys: 140, dia: 90 },
      display: "140/90",
    });
    expect(next.corrections).toBe(1);
    const bp = next.fields.find((entry) => entry.field.name === "bp");
    expect(bp?.display).toBe("140/90");
    expect(bp?.status).toBe("green");
    expect(next.phase).toBe("checking");
    expect(rechecked(next).phase).toBe("saving");
  });

  it("treats a correction with no value as unclear rather than guessing", () => {
    const next = visitReducer(toVerifying(), { type: "ANSWER", intent: "correct" });
    expect(next.phase).toBe("verifying");
    expect(next.unclearCount).toBe(1);
    const bp = next.fields.find((entry) => entry.field.name === "bp");
    expect(bp?.status).toBe("amber");
  });

  it("asks for the correct value on a rejection, without moving on", () => {
    const next = visitReducer(toVerifying(), { type: "ANSWER", intent: "reject" });
    expect(next.phase).toBe("verifying");
    expect(next.mode).toBe("ask-correct");
    expect(next.index).toBe(0);
  });

  it("re-asks once, then offers the keypad", () => {
    const once = visitReducer(toVerifying(), { type: "ANSWER", intent: "unclear" });
    expect(once.mode).toBe("awaiting");
    expect(once.unclearCount).toBe(1);

    const twice = visitReducer(once, { type: "ANSWER", intent: "unclear" });
    expect(twice.phase).toBe("keypad");
    expect(twice.keypadField).toBe("bp");
  });

  it("ignores answers outside verification", () => {
    expect(visitReducer(toReview(), { type: "ANSWER", intent: "confirm" }).phase).toBe("review");
  });
});

describe("skipping a condition ask", () => {
  const payload = response({
    fields: [
      field("name", { value: "Sunita", display: "Sunita", status: "green" }),
      field("blood_sugar", { status: "amber" }),
    ],
    readback_plan: [{ ...readback("blood_sugar"), skippable: true }],
  });

  it("advances and stores the reason", () => {
    const next = visitReducer(toVerifying(payload), {
      type: "SKIP_FIELD",
      field: "blood_sugar",
      reason: "  is patient ko sugar nahi hai  ",
    });
    expect(next.skipped).toEqual([
      { field: "blood_sugar", reason: "is patient ko sugar nahi hai" },
    ]);
    expect(next.phase).toBe("checking");
  });

  it("refuses a skip without a reason", () => {
    const next = visitReducer(toVerifying(payload), {
      type: "SKIP_FIELD",
      field: "blood_sugar",
      reason: "   ",
    });
    expect(next.skipped).toEqual([]);
    expect(next.phase).toBe("verifying");
  });

  it("ignores a skip outside verification", () => {
    const next = visitReducer(toReview(payload), {
      type: "SKIP_FIELD",
      field: "blood_sugar",
      reason: "no sugar",
    });
    expect(next.skipped).toEqual([]);
    expect(next.phase).toBe("review");
  });
});

describe("keypad", () => {
  it("accepts an entry, marks it corrected and advances", () => {
    const keypad = run(toVerifying(), [{ type: "ANSWER", intent: "unclear" }, { type: "ANSWER", intent: "unclear" }]);
    expect(keypad.phase).toBe("keypad");

    const next = visitReducer(keypad, {
      type: "KEYPAD_SUBMIT",
      field: "bp",
      value: { sys: 130, dia: 85 },
      display: "130/85",
    });
    expect(next.phase).toBe("checking");
    expect(rechecked(next).phase).toBe("saving");
    expect(next.corrections).toBe(1);
    expect(next.fields.find((entry) => entry.field.name === "bp")?.display).toBe("130/85");
  });

  it("can be closed to go back to the question", () => {
    const keypad = run(toVerifying(), [{ type: "ANSWER", intent: "unclear" }, { type: "ANSWER", intent: "unclear" }]);
    const back = visitReducer(keypad, { type: "CLOSE_KEYPAD" });
    expect(back.phase).toBe("verifying");
    expect(back.mode).toBe("ask-correct");
  });

  it("can be opened directly from review", () => {
    expect(visitReducer(toReview(), { type: "OPEN_KEYPAD", field: "bp" }).phase).toBe("keypad");
  });

  it("ignores a submission when the keypad is not open", () => {
    const state = toVerifying();
    expect(
      visitReducer(state, { type: "KEYPAD_SUBMIT", field: "bp", value: 1, display: "1" }).phase,
    ).toBe("verifying");
  });
});

describe("the red-field rule", () => {
  const redPayload = response({
    fields: [
      field("name", { status: "green", value: "Sunita", display: "Sunita" }),
      field("bp", { status: "red", display: "450/300", value: { sys: 450, dia: 300 } }),
    ],
    readback_plan: [readback("bp")],
  });

  it("does not save a red field until it is settled", () => {
    const verifying = toVerifying(redPayload);
    const confirmed = visitReducer(verifying, { type: "ANSWER", intent: "confirm" });
    expect(confirmed.fields.find((entry) => entry.field.name === "bp")?.status).toBe("green");
    expect(confirmed.phase).toBe("checking");
    expect(rechecked(confirmed).phase).toBe("saving");
  });

  it("refuses to save a red field the plan never asked about, and opens the keypad", () => {
    const payload = response({
      fields: [field("weight_kg", { status: "red", display: "500", value: 500 })],
      readback_plan: [],
    });
    const next = visitReducer(toReview(payload), { type: "CONTINUE_REVIEW" });
    expect(next.phase).toBe("keypad");
    expect(next.keypadField).toBe("weight_kg");
    expect(allRedResolved(next)).toBe(false);
  });

  it("saves once that red field is entered", () => {
    const payload = response({
      fields: [field("weight_kg", { status: "red", display: "500", value: 500 })],
      readback_plan: [],
    });
    const keypad = visitReducer(toReview(payload), { type: "CONTINUE_REVIEW" });
    const next = visitReducer(keypad, {
      type: "KEYPAD_SUBMIT",
      field: "weight_kg",
      value: 50,
      display: "50",
    });
    expect(next.phase).toBe("checking");
    expect(rechecked(next).phase).toBe("saving");
    expect(allRedResolved(next)).toBe(true);
  });
});

describe("danger and saving", () => {
  const withAlert = response({
    danger_alerts: [
      {
        rule_id: "preg_high_bp_headache",
        message_hinglish: "Khatre ka sanket ho sakta hai.",
        message_en: "Possible danger sign.",
        matched_fields: ["bp"],
        reviewed_by_clinician: false,
      },
    ],
  });

  it("reaches danger after the last question, then saves on continue", () => {
    const checking = visitReducer(toVerifying(withAlert), { type: "ANSWER", intent: "confirm" });
    expect(checking.phase).toBe("checking");
    const verified = rechecked(checking, withAlert.danger_alerts);
    expect(verified.phase).toBe("danger");
    const saving = visitReducer(verified, { type: "DANGER_CONTINUE" });
    expect(saving.phase).toBe("saving");
    expect(visitReducer(saving, { type: "SAVE_DONE", pendingSync: true }).phase).toBe("saved");
  });

  it("raises the danger screen when the correction made the value dangerous", () => {
    // As heard the pressure is safe; after correction it is not. The rules must see
    // the confirmed value, which is the whole point of the re-check.
    const payload = response({
      fields: [
        field("name", { status: "green", value: "Sunita", display: "Sunita" }),
        field("bp", {
          status: "amber",
          value: { sys: 150, dia: 100 },
          display: "150/100",
        }),
      ],
      readback_plan: [],
      danger_alerts: [],
    });
    const checking = visitReducer(toReview(payload), { type: "CONTINUE_REVIEW" });
    expect(checking.alerts).toEqual([]);
    expect(rechecked(checking, [ALERT]).phase).toBe("danger");
  });

  it("an empty re-check clears an alert that no longer applies", () => {
    const checking = visitReducer(toVerifying(withAlert), { type: "ANSWER", intent: "confirm" });
    const next = rechecked(checking, []);
    expect(next.alerts).toEqual([]);
    expect(next.phase).toBe("saving");
  });

  it("ignores a re-check outside the checking phase", () => {
    expect(rechecked(initialState(), [ALERT]).phase).toBe("idle");
    expect(rechecked(initialState(), [ALERT]).alerts).toEqual([]);
  });

  it("records whether the save still needs to sync", () => {
    const saving = rechecked(
      visitReducer(toReview(response({ readback_plan: [] })), {
        type: "CONTINUE_REVIEW",
      }),
    );
    const saved = visitReducer(saving, { type: "SAVE_DONE", pendingSync: false });
    expect(saved.phase).toBe("saved");
    expect(saved.pendingSync).toBe(false);
  });

  it("lets a settled sync clear the pending mark on the saved screen", () => {
    const saving = rechecked(
      visitReducer(toReview(response({ readback_plan: [] })), {
        type: "CONTINUE_REVIEW",
      }),
    );
    const saved = visitReducer(saving, { type: "SAVE_DONE", pendingSync: true });
    expect(saved.pendingSync).toBe(true);

    const synced = visitReducer(saved, { type: "SYNC_SETTLED", pending: false });
    expect(synced.pendingSync).toBe(false);
    expect(synced.phase).toBe("saved");
  });

  it("ignores a settled sync outside the saved phase", () => {
    const state = toReview();
    expect(visitReducer(state, { type: "SYNC_SETTLED", pending: false }).pendingSync).toBe(false);
    expect(visitReducer(initialState(), { type: "SYNC_SETTLED", pending: true })).toEqual(
      initialState(),
    );
  });

  it("ignores danger and save actions from the wrong phase", () => {
    expect(visitReducer(initialState(), { type: "DANGER_CONTINUE" }).phase).toBe("idle");
    expect(visitReducer(initialState(), { type: "SAVE_DONE", pendingSync: true }).phase).toBe(
      "idle",
    );
  });
});

describe("reset and settings", () => {
  it("returns to idle but keeps the chosen language and noise level", () => {
    const state = run(initialState(), [
      { type: "SET_LANG", lang: "en" },
      { type: "SET_NOISE", noise: "high" },
      { type: "START_LISTENING" },
      { type: "TRANSCRIPT", transcript: "kavita" },
      { type: "EXTRACT_FAILED", message: "boom" },
    ]);
    const reset = visitReducer(state, { type: "RESET" });
    expect(reset.phase).toBe("idle");
    expect(reset.lang).toBe("en");
    expect(reset.noise).toBe("high");
    expect(reset.error).toBeNull();
    expect(reset.fields).toHaveLength(0);
  });

  it("cancels any in-progress flow back to a clean idle", () => {
    const cancelled = visitReducer(toVerifying(), { type: "CANCEL" });
    expect(cancelled.phase).toBe("idle");
    expect(cancelled.plan).toHaveLength(0);
  });

  it("ignores cancel when idle", () => {
    const state = initialState();
    expect(visitReducer(state, { type: "CANCEL" })).toBe(state);
  });
});

describe("a field the plan asks for but the extractor did not produce", () => {
  it("stores a typed answer instead of dropping it", () => {
    const payload = response({
      fields: [
        field("bp", { value: { sys: 150, dia: 100 }, display: "150/100", status: "amber" }),
      ],
      readback_plan: [readback("name")],
    });
    const state = toVerifying(payload);
    expect(state.fields.some((entry) => entry.field.name === "name")).toBe(false);

    const next = visitReducer(state, {
      type: "ANSWER",
      intent: "correct",
      value: "Sunita",
      display: "Sunita",
    });

    const name = next.fields.find((entry) => entry.field.name === "name");
    expect(name?.value).toBe("Sunita");
    expect(name?.resolved).toBe(true);
    // The only question is settled, so the visit moves on to the danger re-check.
    expect(next.phase).toBe("checking");
  });
});

describe("curing a condition or an open illness from the review screen", () => {
  const ISSUE = {
    code: "fever",
    opened_at: "2026-12-05",
    missing_fields: ["temp_c"],
    status: "open" as const,
  };

  const withHistory = () =>
    toReview(
      response({
        meta: {
          visit_kind: "antenatal",
          readback_cap: 4,
          thresholds: { green: 0.85, amber: 0.6 },
          conditions_active: ["diabetes", "hypertension"],
          open_issues: [ISSUE],
        },
      }),
    );

  it("removes and restores a chronic condition", () => {
    const cured = visitReducer(withHistory(), {
      type: "RESOLVE_CONDITION",
      code: "diabetes",
    });
    expect(cured.conditionsActive).toEqual(["hypertension"]);

    const restored = visitReducer(cured, {
      type: "RESTORE_CONDITION",
      code: "diabetes",
    });
    expect(restored.conditionsActive).toEqual(["diabetes", "hypertension"]);
  });

  it("removes and restores an open illness", () => {
    const cured = visitReducer(withHistory(), {
      type: "RESOLVE_OPEN_ISSUE",
      code: "fever",
    });
    expect(cured.openIssues).toEqual([]);

    const restored = visitReducer(cured, {
      type: "RESTORE_OPEN_ISSUE",
      issue: ISSUE,
    });
    expect(restored.openIssues).toEqual([ISSUE]);
  });

  it("snoozes an open illness instead of curing it", () => {
    const snoozed = visitReducer(withHistory(), {
      type: "SNOOZE_OPEN_ISSUE",
      code: "fever",
    });
    expect(snoozed.openIssues[0]?.status).toBe("snoozed");
  });

  it("ignores the chip actions outside review", () => {
    expect(
      visitReducer(initialState(), { type: "RESOLVE_CONDITION", code: "diabetes" })
        .conditionsActive,
    ).toEqual([]);
  });
});

describe("the next survey date on the review screen", () => {
  it("adds a date as a stored field and counts the correction", () => {
    const next = visitReducer(toReview(), { type: "SET_NEXT_VISIT", date: "2026-12-20" });

    expect(next.fields.find((entry) => entry.field.name === "next_visit")).toMatchObject({
      value: "2026-12-20",
      display: "2026-12-20",
      status: "green",
      resolved: true,
    });
    expect(next.fields).toHaveLength(toReview().fields.length + 1);
    expect(next.corrections).toBe(1);
  });

  it("replaces a date that extraction already captured", () => {
    const payload = response({
      fields: [
        field("name", { value: "Sunita", display: "Sunita", status: "green" }),
        field("next_visit", { value: "2026-12-15", display: "2026-12-15", status: "green" }),
      ],
      readback_plan: [],
    });
    const next = visitReducer(toReview(payload), {
      type: "SET_NEXT_VISIT",
      date: "2026-12-22",
    });

    const entries = next.fields.filter((entry) => entry.field.name === "next_visit");
    expect(entries).toHaveLength(1);
    expect(entries[0]?.value).toBe("2026-12-22");
  });

  it("clears the field so a past deadline does not repeat", () => {
    const withDate = visitReducer(toReview(), { type: "SET_NEXT_VISIT", date: "2026-12-20" });
    const cleared = visitReducer(withDate, { type: "SET_NEXT_VISIT", date: null });

    expect(cleared.fields.some((entry) => entry.field.name === "next_visit")).toBe(false);
    expect(cleared.corrections).toBe(2);
  });

  it("does nothing outside the review screen", () => {
    const idle = initialState();
    expect(visitReducer(idle, { type: "SET_NEXT_VISIT", date: "2026-12-20" })).toBe(idle);
  });

  it("does not count a clear when there was no date to clear", () => {
    const state = toReview();
    expect(visitReducer(state, { type: "SET_NEXT_VISIT", date: null })).toBe(state);
  });
});

describe("retrying a failed note", () => {
  it("starts a fresh processing visit from the exact note", () => {
    const next = visitReducer(initialState(), {
      type: "RETRY_NOTE",
      transcript: "  Sunita ka BP 150/100\nkal PHC  ",
      alternatives: [{ text: "raw", confidence: 0.4 }],
      confidence: 0.4,
      lang: "en",
      noise: "high",
    });

    expect(next.phase).toBe("processing");
    expect(next.transcript).toBe("Sunita ka BP 150/100\nkal PHC");
    expect(next.lang).toBe("en");
    expect(next.noise).toBe("high");
    expect(next.fields).toEqual([]);
    expect(next.alternatives).toHaveLength(1);
  });

  it("ignores an empty note", () => {
    const state = initialState();
    expect(
      visitReducer(state, {
        type: "RETRY_NOTE",
        transcript: "   ",
        lang: "en",
        noise: "low",
      }),
    ).toBe(state);
  });
});

describe("server replacement after offline-lite", () => {
  it("replaces values and reasons on review with no duplicate field", () => {
    const offline = response({
      fields: [
        field("bp", {
          value: { sys: 150, dia: 100 },
          display: "150/100",
          status: "amber",
          reasons: ["offline_lite"],
          needs_readback: true,
        }),
      ],
      readback_plan: [readback("bp")],
    });
    const server = response({
      fields: [
        field("bp", {
          value: { sys: 120, dia: 80 },
          display: "120/80",
          status: "green",
          reasons: [],
          needs_readback: false,
        }),
      ],
      readback_plan: [],
    });

    const next = visitReducer(toReview(offline), {
      type: "EXTRACT_MERGED",
      response: mergeServerExtraction(offline, server),
    });

    const bpFields = next.fields.filter((entry) => entry.field.name === "bp");
    expect(bpFields).toHaveLength(1);
    expect(bpFields[0]?.field.value).toEqual({ sys: 120, dia: 80 });
    expect(bpFields[0]?.field.status).toBe("green");
    expect(bpFields[0]?.field.reasons).toEqual([]);
  });
});
