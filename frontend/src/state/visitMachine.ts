/**
 * The visit dialogue, as a pure reducer.
 *
 * Screens render `state.phase`; they never decide the next phase themselves. Every
 * transition in `07_ENGINE_SPEC.md` section 7 is here, and only here.
 *
 * The one rule that must never break: a red field cannot reach SAVE unless it was
 * confirmed, corrected, or typed on the keypad.
 */

import type {
  AlternativeInput,
  DangerAlert,
  ExtractResponse,
  FieldOut,
  Intent,
  Lang,
  LocalLocation,
  NoiseLevel,
  OpenIssue,
  ReadbackOut,
  Status,
  TrendNotice,
} from "../api/types";
import type { SpeechFailure } from "../lib/speech";

export type Phase =
  | "idle"
  | "listening"
  | "processing"
  | "review"
  | "verifying"
  | "keypad"
  /** Waiting for the rules to be re-run on the confirmed values. */
  | "checking"
  | "danger"
  | "saving"
  | "saved"
  | "error";

export type VerifyMode = "speaking" | "awaiting" | "ask-correct";

export type ErrorReason = "no-speech" | "denied" | "unsupported" | "network" | "server" | "other";

export type FailureReason = SpeechFailure | "server";

export interface FieldState {
  field: FieldOut;
  status: Status;
  value: unknown;
  display: string;
  /** Confirmed, corrected, or keypad-entered. */
  resolved: boolean;
  /** The value was replaced rather than confirmed as heard. */
  corrected: boolean;
}

export interface VisitError {
  reason: ErrorReason;
  message: string;
}

export interface VisitState {
  phase: Phase;
  lang: Lang;
  noise: NoiseLevel;
  transcript: string;
  alternatives: AlternativeInput[];
  /** Explicitly `undefined` when the value did not come from the microphone. */
  asrConfidence: number | undefined;
  interim: string;
  fields: FieldState[];
  plan: ReadbackOut[];
  alerts: DangerAlert[];
  /** The patient's active conditions after this note (PROD-4). */
  conditionsActive: string[];
  /** Episodic illnesses still open after this note (OPEN-1). */
  openIssues: OpenIssue[];
  /** Questions declined with a reason; saved with the record, never hidden. */
  skipped: { field: string; reason: string }[];
  /** Cross-visit notices; shown, never treated as danger (PROD-2). */
  trendNotices: TrendNotice[];
  visitKind: string;
  /** WF-C4: local-only; never sent to the API. */
  localLocation: LocalLocation | null;
  /** Index into `plan` of the question being asked. */
  index: number;
  mode: VerifyMode;
  unclearCount: number;
  corrections: number;
  /** Consecutive listening failures; two in a row falls back to IDLE. */
  listeningFailures: number;
  keypadField: string | null;
  error: VisitError | null;
  /** True when the record was saved locally and still needs to sync. */
  pendingSync: boolean;
  /** "rules" or "rules+llm", from the response. */
  engine: string;
  llmStatus: string;
}

export type VisitAction =
  | { type: "SET_LANG"; lang: Lang }
  | { type: "SET_NOISE"; noise: NoiseLevel }
  | { type: "START_LISTENING" }
  | { type: "LISTENING_INTERIM"; text: string }
  | { type: "TRANSCRIPT"; transcript: string; alternatives?: AlternativeInput[]; confidence?: number }
  | { type: "SUBMIT_TEXT"; transcript: string }
  | { type: "CLOUD_TRANSCRIPT"; transcript: string; confidence?: number | undefined }
  | { type: "RETRY_TEXT"; transcript: string }
  | {
      type: "RETRY_NOTE";
      transcript: string;
      alternatives?: AlternativeInput[];
      confidence?: number;
      lang: Lang;
      noise: NoiseLevel;
    }
  | { type: "EDIT_FIELD"; field: string; value: unknown; display: string }
  | { type: "SET_NEXT_VISIT"; date: string | null }
  | { type: "SET_LOCAL_LOCATION"; location: LocalLocation | null }
  | { type: "SPEECH_FAILED"; reason: FailureReason }
  | { type: "CANCEL" }
  | { type: "EXTRACT_SUCCEEDED"; response: ExtractResponse }
  | { type: "EXTRACT_MERGED"; response: ExtractResponse }
  | { type: "EXTRACT_FAILED"; message: string }
  | { type: "CONTINUE_REVIEW" }
  | { type: "PROMPT_SPOKEN" }
  | { type: "ANSWER"; intent: Intent; value?: unknown; display?: string | undefined }
  | { type: "SKIP_FIELD"; field: string; reason: string }
  | { type: "OPEN_KEYPAD"; field: string }
  | { type: "CLOSE_KEYPAD" }
  | { type: "KEYPAD_SUBMIT"; field: string; value: unknown; display: string }
  | { type: "DANGER_RECHECKED"; alerts: DangerAlert[] }
  | { type: "DANGER_CONTINUE" }
  | { type: "RESOLVE_CONDITION"; code: string }
  | { type: "RESTORE_CONDITION"; code: string }
  | { type: "RESOLVE_OPEN_ISSUE"; code: string }
  | { type: "RESTORE_OPEN_ISSUE"; issue: OpenIssue }
  | { type: "SNOOZE_OPEN_ISSUE"; code: string }
  | { type: "SAVE_DONE"; pendingSync: boolean }
  | { type: "SYNC_SETTLED"; pending: boolean }
  | { type: "RESET" };

const FAILURE_MESSAGE: Record<ErrorReason, string> = {
  "no-speech": "Awaaz saaf nahi aayi. Phone paas laakar dobara boliye.",
  denied: "Microphone band hai. Browser settings mein allow karein, ya sample ya typing use karein.",
  unsupported: "Is browser mein awaaz support nahi hai. Sample ya typing use karein.",
  network: "Server se connection nahi bana. Sample ya typing se try karein.",
  server: "Server se jawab nahi aaya. Sample ya typing se try karein.",
  other: "Awaaz samajh nahi aayi. Dobara boliye, ya sample ya typing use karein.",
};

export function initialState(
  overrides: Partial<Pick<VisitState, "lang" | "noise">> = {},
): VisitState {
  return {
    phase: "idle",
    lang: overrides.lang ?? "hinglish",
    noise: overrides.noise ?? "low",
    transcript: "",
    alternatives: [],
    asrConfidence: undefined,
    interim: "",
    fields: [],
    plan: [],
    alerts: [],
    conditionsActive: [],
    openIssues: [],
    skipped: [],
    trendNotices: [],
    visitKind: "general",
    localLocation: null,
    index: 0,
    mode: "speaking",
    unclearCount: 0,
    corrections: 0,
    listeningFailures: 0,
    keypadField: null,
    error: null,
    pendingSync: false,
    engine: "rules",
    llmStatus: "disabled",
  };
}

function toFieldStates(fields: readonly FieldOut[]): FieldState[] {
  return fields.map((field) => ({
    field,
    status: field.status,
    value: field.value,
    display: field.display,
    resolved: field.status === "green",
    corrected: false,
  }));
}

function replaceField(
  fields: readonly FieldState[],
  name: string,
  value: unknown,
  display: string,
): FieldState[] {
  const updated = fields.map((entry) =>
    entry.field.name === name
      ? { ...entry, value, display, status: "green" as Status, resolved: true, corrected: true }
      : entry,
  );
  if (fields.some((entry) => entry.field.name === name)) return updated;

  // A read-back can ask for a field the extractor did not produce: the patient's
  // name when the note only said "Ramesh ki wife". The answer must be stored, not
  // dropped for being absent from the original field list.
  return [
    ...updated,
    {
      field: {
        name,
        value,
        display,
        confidence: 1,
        status: "green" as Status,
        reasons: ["answered_after_readback"],
        needs_readback: false,
      },
      status: "green" as Status,
      value,
      display,
      resolved: true,
      corrected: true,
    },
  ];
}

function confirmField(fields: readonly FieldState[], name: string): FieldState[] {
  return fields.map((entry) =>
    entry.field.name === name
      ? { ...entry, status: "green" as Status, resolved: true }
      : entry,
  );
}

function currentPlanField(state: VisitState): string | null {
  return state.plan[state.index]?.field ?? null;
}

/** Move on after a field is settled, or leave verification entirely. */
function afterField(state: VisitState): VisitState {
  const nextIndex = state.index + 1;
  if (nextIndex < state.plan.length) {
    return {
      ...state,
      phase: "verifying",
      index: nextIndex,
      mode: "speaking",
      unclearCount: 0,
      keypadField: null,
    };
  }
  return proceedAfterVerification(state);
}

/**
 * The red-field invariant lives here: if any red field is still unresolved, the
 * keypad opens for it instead of continuing to danger or save.
 */
function proceedAfterVerification(state: VisitState): VisitState {
  const unresolvedRed = state.fields.find((entry) => entry.status === "red" && !entry.resolved);
  if (unresolvedRed) {
    return {
      ...state,
      phase: "keypad",
      keypadField: unresolvedRed.field.name,
      mode: "ask-correct",
    };
  }

  // The alerts from extraction describe the values as first heard. A correction can
  // turn a safe value into a dangerous one, so the rules are re-run on the confirmed
  // values before saving. App.tsx dispatches the result; if that call fails it sends
  // the extraction alerts, so a network problem can never block a visit.
  return {
    ...state,
    phase: "checking",
    keypadField: null,
  };
}

function failureState(state: VisitState, reason: ErrorReason, extra: Partial<VisitState> = {}): VisitState {
  return {
    ...state,
    ...extra,
    phase: "error",
    error: { reason, message: FAILURE_MESSAGE[reason] },
    listeningFailures:
      reason === "no-speech" ? state.listeningFailures + 1 : state.listeningFailures,
  };
}

function speechFailureToReason(reason: FailureReason): ErrorReason {
  if (reason === "server") return "server";
  return reason;
}

export function visitReducer(state: VisitState, action: VisitAction): VisitState {
  switch (action.type) {
    case "SET_LANG":
      return { ...state, lang: action.lang };

    case "SET_NOISE":
      return { ...state, noise: action.noise };

    case "START_LISTENING":
      if (state.phase !== "idle" && state.phase !== "error") return state;
      return { ...state, phase: "listening", interim: "", error: null };

    case "LISTENING_INTERIM":
      if (state.phase !== "listening") return state;
      return { ...state, interim: action.text };

    case "TRANSCRIPT": {
      if (state.phase !== "listening") return state;
      const transcript = action.transcript.trim();
      if (!transcript) {
        return failureState(state, "no-speech", { interim: "" });
      }
      return {
        ...state,
        phase: "processing",
        transcript,
        alternatives: action.alternatives ?? [],
        asrConfidence: action.confidence,
        interim: "",
        listeningFailures: 0,
        error: null,
      };
    }

    case "SUBMIT_TEXT": {
      // Typed fallback: usable from IDLE and from ERROR, never from a flow in progress.
      if (state.phase !== "idle" && state.phase !== "error") return state;
      const transcript = action.transcript.trim();
      if (!transcript) return state;
      return {
        ...state,
        phase: "processing",
        transcript,
        alternatives: [],
        asrConfidence: undefined,
        listeningFailures: 0,
        error: null,
      };
    }

    case "CLOUD_TRANSCRIPT": {
      if (state.phase !== "idle" && state.phase !== "error") return state;
      const transcript = action.transcript.trim();
      if (!transcript) return failureState(state, "no-speech", { interim: "" });
      return {
        ...state,
        phase: "processing",
        transcript,
        alternatives: [],
        asrConfidence: action.confidence,
        listeningFailures: 0,
        error: null,
      };
    }

    case "RETRY_NOTE": {
      // WF-F1: start a fresh visit from a raw note kept after a failed extraction.
      const transcript = action.transcript.trim();
      if (!transcript) return state;
      return {
        ...initialState({ lang: action.lang, noise: action.noise }),
        phase: "processing",
        transcript,
        alternatives: action.alternatives ?? [],
        asrConfidence: action.confidence,
        error: null,
      };
    }

    case "RETRY_TEXT": {
      if (state.phase !== "review") return state;
      const transcript = action.transcript.trim();
      if (!transcript) return state;
      return {
        ...state,
        phase: "processing",
        transcript,
        alternatives: [],
        asrConfidence: undefined,
        error: null,
      };
    }

    case "EDIT_FIELD": {
      if (state.phase !== "review" && state.phase !== "verifying") return state;
      const fields = replaceField(state.fields, action.field, action.value, action.display);
      if (state.phase === "verifying" && currentPlanField(state) === action.field) {
        return afterField({
          ...state,
          fields,
          corrections: state.corrections + 1,
        });
      }
      return { ...state, fields, corrections: state.corrections + 1 };
    }

    case "SET_NEXT_VISIT": {
      // The next survey date is captured on the review screen, beside the fields.
      // Clearing removes the field entirely, so the saved record has no deadline.
      if (state.phase !== "review") return state;
      if (action.date === null) {
        if (!state.fields.some((entry) => entry.field.name === "next_visit")) return state;
        return {
          ...state,
          fields: state.fields.filter((entry) => entry.field.name !== "next_visit"),
          corrections: state.corrections + 1,
        };
      }
      return {
        ...state,
        fields: replaceField(state.fields, "next_visit", action.date, action.date),
        corrections: state.corrections + 1,
      };
    }

    case "SET_LOCAL_LOCATION": {
      if (state.phase !== "review" && state.phase !== "verifying") return state;
      return { ...state, localLocation: action.location };
    }

    case "SPEECH_FAILED": {
      // Only a visit capture can fail the flow: from idle (a microphone that fails
      // before it starts) or listening. A failed answer-by-voice is handled beside
      // the read-back, so it can never reset the visit or lose the draft.
      if (!["listening", "idle", "error"].includes(state.phase)) return state;
      const reason: ErrorReason = speechFailureToReason(action.reason);
      // A second listening failure in a row drops back to IDLE, where the samples live.
      if (reason === "no-speech" && state.listeningFailures >= 1) {
        return {
          ...state,
          phase: "idle",
          interim: "",
          listeningFailures: 2,
          error: { reason: "no-speech", message: FAILURE_MESSAGE["no-speech"] },
        };
      }
      return failureState(state, reason, { interim: "" });
    }

    case "CANCEL":
      if (state.phase === "idle" || state.phase === "saved") return state;
      return { ...state, ...initialState({ lang: state.lang, noise: state.noise }) };

    case "EXTRACT_SUCCEEDED": {
      if (state.phase !== "processing") return state;
      const { response } = action;
      return {
        ...state,
        phase: "review",
        fields: toFieldStates(response.fields),
        plan: response.readback_plan,
        alerts: response.danger_alerts,
        trendNotices: response.trend_notices ?? [],
        conditionsActive: response.meta.conditions_active ?? [],
        openIssues: response.meta.open_issues ?? [],
        visitKind: response.meta.visit_kind,
        engine: response.meta.engine ?? "rules",
        llmStatus: response.meta.llm_status ?? "disabled",
        transcript: response.normalized_transcript || state.transcript,
        index: 0,
        mode: "speaking",
        unclearCount: 0,
        corrections: 0,
        keypadField: null,
        error: null,
      };
    }

    case "EXTRACT_MERGED": {
      // WF-F2: a later server response wins while the visit is still on review.
      if (state.phase !== "review") return state;
      const { response } = action;
      return {
        ...state,
        fields: toFieldStates(response.fields),
        plan: response.readback_plan,
        alerts: response.danger_alerts,
        trendNotices: response.trend_notices ?? [],
        conditionsActive: response.meta.conditions_active ?? state.conditionsActive,
        openIssues: response.meta.open_issues ?? state.openIssues,
        visitKind: response.meta.visit_kind,
        engine: response.meta.engine ?? "rules",
        llmStatus: response.meta.llm_status ?? "disabled",
        transcript: response.normalized_transcript || state.transcript,
        index: 0,
        mode: "speaking",
        unclearCount: 0,
        corrections: 0,
        keypadField: null,
      };
    }

    case "EXTRACT_FAILED":
      if (state.phase !== "processing") return state;
      return failureState(state, "server", { transcript: state.transcript });

    case "CONTINUE_REVIEW": {
      if (state.phase !== "review") return state;
      if (state.plan.length > 0) {
        return { ...state, phase: "verifying", index: 0, mode: "speaking", unclearCount: 0 };
      }
      return proceedAfterVerification(state);
    }

    case "PROMPT_SPOKEN":
      if (state.phase !== "verifying") return state;
      return { ...state, mode: "awaiting" };

    case "ANSWER": {
      if (state.phase !== "verifying") return state;
      const fieldName = currentPlanField(state);
      if (!fieldName) return state;

      if (action.intent === "confirm") {
        return afterField({ ...state, fields: confirmField(state.fields, fieldName) });
      }

      if (action.intent === "correct") {
        if (action.value === undefined || action.value === null) {
          // "correct" with nothing usable is really an unclear answer.
          return visitReducer(state, { type: "ANSWER", intent: "unclear" });
        }
        if (action.display !== undefined) {
          const display = action.display;
          return afterField({
            ...state,
            fields: replaceField(state.fields, fieldName, action.value, display),
            corrections: state.corrections + 1,
          });
        }
        const display = String(action.value);
        return afterField({
          ...state,
          fields: replaceField(state.fields, fieldName, action.value, display),
          corrections: state.corrections + 1,
        });
      }

      if (action.intent === "reject") {
        // No replacement value yet: ask for one, and let the worker speak or type it.
        return { ...state, mode: "ask-correct", unclearCount: state.unclearCount };
      }

      // unclear
      const unclearCount = state.unclearCount + 1;
      if (unclearCount >= 2) {
        return { ...state, phase: "keypad", keypadField: fieldName, unclearCount };
      }
      return { ...state, mode: "awaiting", unclearCount };
    }

    case "SKIP_FIELD": {
      if (state.phase !== "verifying") return state;
      const fieldName = currentPlanField(state);
      if (!fieldName) return state;
      const reason = action.reason.trim();
      if (!reason) return state;
      return afterField({
        ...state,
        skipped: [...state.skipped, { field: fieldName, reason }],
      });
    }

    case "OPEN_KEYPAD": {
      if (state.phase !== "verifying" && state.phase !== "review") return state;
      return { ...state, phase: "keypad", keypadField: action.field, mode: "ask-correct" };
    }

    case "CLOSE_KEYPAD": {
      if (state.phase !== "keypad") return state;
      return { ...state, phase: "verifying", keypadField: null, mode: "ask-correct" };
    }

    case "KEYPAD_SUBMIT": {
      if (state.phase !== "keypad") return state;
      const fields = replaceField(state.fields, action.field, action.value, action.display);
      const fromPlan = currentPlanField(state) === action.field;
      const withEntry: VisitState = {
        ...state,
        fields,
        keypadField: null,
        unclearCount: 0,
        corrections: state.corrections + (fromPlan ? 1 : 0),
        phase: "verifying",
      };
      return fromPlan ? afterField(withEntry) : proceedAfterVerification({ ...withEntry, phase: "verifying" });
    }

    case "DANGER_RECHECKED": {
      if (state.phase !== "checking") return state;
      return {
        ...state,
        alerts: action.alerts,
        phase: action.alerts.length > 0 ? "danger" : "saving",
      };
    }

    case "DANGER_CONTINUE":
      if (state.phase !== "danger") return state;
      return { ...state, phase: "saving" };

    case "RESOLVE_CONDITION": {
      if (state.phase !== "review" && state.phase !== "verifying") return state;
      return {
        ...state,
        conditionsActive: state.conditionsActive.filter((code) => code !== action.code),
      };
    }

    case "RESTORE_CONDITION": {
      if (state.phase !== "review" && state.phase !== "verifying") return state;
      if (state.conditionsActive.includes(action.code)) return state;
      return {
        ...state,
        conditionsActive: [...state.conditionsActive, action.code].sort(),
      };
    }

    case "RESOLVE_OPEN_ISSUE": {
      if (state.phase !== "review" && state.phase !== "verifying") return state;
      return {
        ...state,
        openIssues: state.openIssues.filter((issue) => issue.code !== action.code),
      };
    }

    case "RESTORE_OPEN_ISSUE": {
      if (state.phase !== "review" && state.phase !== "verifying") return state;
      if (state.openIssues.some((issue) => issue.code === action.issue.code)) return state;
      return { ...state, openIssues: [...state.openIssues, action.issue] };
    }

    case "SNOOZE_OPEN_ISSUE": {
      if (state.phase !== "review" && state.phase !== "verifying") return state;
      return {
        ...state,
        openIssues: state.openIssues.map((issue) =>
          issue.code === action.code ? { ...issue, status: "snoozed" as const } : issue,
        ),
      };
    }

    case "SAVE_DONE":
      if (state.phase !== "saving") return state;
      return { ...state, phase: "saved", pendingSync: action.pendingSync };

    case "SYNC_SETTLED":
      // Only the saved screen can change its mind about the queue.
      if (state.phase !== "saved") return state;
      return { ...state, pendingSync: action.pending };

    case "RESET":
      return initialState({ lang: state.lang, noise: state.noise });

    default:
      return state;
  }
}

/* Selectors, so screens read state instead of re-deriving it. */

export function currentField(state: VisitState): FieldState | null {
  const name = currentPlanField(state);
  if (!name) return null;
  return state.fields.find((entry) => entry.field.name === name) ?? null;
}

export function currentReadback(state: VisitState): ReadbackOut | null {
  return state.plan[state.index] ?? null;
}

/** True when every red field has been settled. */
export function allRedResolved(state: VisitState): boolean {
  return state.fields.every((entry) => entry.status !== "red" || entry.resolved);
}

/** Words for a status, always paired with an icon and colour in the UI. */
export const STATUS_LABEL: Record<Status, { hinglish: string; en: string }> = {
  green: { hinglish: "Pakka", en: "Sure" },
  amber: { hinglish: "Check karein", en: "Check" },
  red: { hinglish: "Galat?", en: "Wrong?" },
};
