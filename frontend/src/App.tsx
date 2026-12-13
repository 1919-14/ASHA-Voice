import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import {
  ApiError,
  checkDanger,
  classifyAnswer,
  extractVisit,
  fetchCapabilities,
  fetchFedLexicon,
  fetchHealth,
  fetchMetrics,
  fetchQuality,
  fetchRecords,
  fetchSummary,
  postFedReport,
  postSync,
  transcribeAudio,
  updateRecord,
} from "./api/client";
import {
  isoToday,
  type AnswerRequest,
  type Capabilities,
  type FedLexicon,
  type Lang,
  type MetricsResponse,
  type NameCheck,
  type QualityResponse,
  type NoiseLevel,
  type RecordField,
  type VisitRecord,
} from "./api/types";
import ChatWidget from "./components/ChatWidget";
import DebugTranscript from "./components/DebugTranscript";
import InstallApp from "./components/InstallApp";
import { useSpeechRecognition } from "./hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "./hooks/useSpeechSynthesis";
import { useVisitAudioRecorder } from "./hooks/useVisitAudioRecorder";
import { copyFor } from "./i18n";
import {
  asrConfidenceForRequest,
  combineCaptures,
  type RecognitionResult,
  type SpeechFailure,
} from "./lib/speech";
import { getStore, type FailedNote } from "./lib/db";
import { buildFailedNote } from "./lib/failedNotes";
import {
  buildAudioClip,
  getAudioStore,
  type AudioClip,
} from "./lib/audioQueue";
import { loadLanguage } from "./lib/language";
import { extractOfflineLite, mergeServerExtraction } from "./lib/offlineLite";
import { getAccount } from "./lib/auth";
import { isSharing, reportFor, setSharing } from "./lib/federated";
import {
  EMPTY_LEARNING,
  forgetLearning,
  hintsFor,
  learnedCount,
  loadLearning,
  rememberVisit,
  type LearningState,
} from "./lib/learning";
import {
  buildVisitRecord,
  isDebugEnabled,
  priorFromRecord,
  setDebugEnabled,
  transcriptExport,
} from "./lib/storage";
import { sessionMetrics } from "./lib/metrics";
import { buildCheckToday, type CheckTodayItem } from "./lib/checkToday";
import {
  createPatient,
  findForInput,
  getPatientStore,
  getWorkerId,
  inputFromVisit,
  mergePatient,
  migratePatients,
  type Patient,
} from "./lib/patients";
import { buildPriorVisitLine } from "./lib/priorVisit";
import { syncQueue } from "./lib/sync";
import { mergeRemoteRecords } from "./lib/syncDown";
import type { TranscriptExport } from "./lib/storage";
import DangerScreen from "./screens/DangerScreen";
import Help from "./screens/Help";
import Home, { type HealthState } from "./screens/Home";
import KeypadScreen from "./screens/KeypadScreen";
import Listening from "./screens/Listening";
import Metrics from "./screens/Metrics";
import Records from "./screens/Records";
import Review from "./screens/Review";
import Saved from "./screens/Saved";
import Summary from "./screens/Summary";
import Tracker from "./screens/Tracker";
import UnderTheHood from "./screens/UnderTheHood";
import Verify from "./screens/Verify";
import {
  currentReadback,
  initialState,
  visitReducer,
  type VisitState,
} from "./state/visitMachine";

/** Which capture the microphone result belongs to. */
type CaptureTarget = "visit" | "answer";

/** The top-level views. A visit in progress always wins over the library. */
type View = "visit" | "tracker" | "records" | "metrics" | "under" | "help" | "summary";

function Working({ label }: { label: string }) {
  return (
    <div className="screen screen--working">
      <p className="working" role="status" aria-live="polite">
        <span className="working__dot" aria-hidden="true" />
        {label}
      </p>
    </div>
  );
}

export default function App() {
  const [state, dispatch] = useReducer(visitReducer, undefined, () =>
    initialState({ lang: loadLanguage() }),
  );

  // A language choice made in the account bar also applies to the mounted app.
  useEffect(() => {
    const onLanguage = (event: Event) => {
      const next = (event as CustomEvent<Lang>).detail;
      if (next === "hi" || next === "en" || next === "hinglish") {
        dispatch({ type: "SET_LANG", lang: next });
      }
    };
    window.addEventListener("asha-language", onLanguage);
    return () => window.removeEventListener("asha-language", onLanguage);
  }, []);

  const [health, setHealth] = useState<HealthState>("checking");
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [capture, setCapture] = useState<TranscriptExport | null>(null);
  const [debugOn, setDebugOn] = useState<boolean>(() => isDebugEnabled());
  const [syncState, setSyncState] = useState<"idle" | "syncing" | "ok" | "failed">("idle");
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState(false);
  const [answerVoiceFailed, setAnswerVoiceFailed] = useState(false);
  /** Every final phrase of the visit being spoken, until the worker taps Done. */
  const [heard, setHeard] = useState("");
  const heardRef = useRef<RecognitionResult[]>([]);
  /**
   * Both engines heard one clip and named different people. Shown on Review so
   * the worker picks; nothing is replaced on her behalf.
   */
  const [nameCheck, setNameCheck] = useState<NameCheck | null>(null);

  // Local caches are scoped to the signed-in account, not just the device: a
  // second account on the same browser must not see the first account's records.
  const workerId = useMemo(() => getAccount()?.id ?? getWorkerId(), []);
  const store = useMemo(() => getStore(workerId), [workerId]);
  const audioStore = useMemo(() => getAudioStore(workerId), [workerId]);
  const patientStore = useMemo(() => getPatientStore(), []);
  /** When the visit began, for the median time per record. */
  const visitStartedAt = useRef<number | null>(null);

  const [view, setView] = useState<View>("visit");
  const [localRecords, setLocalRecords] = useState<VisitRecord[]>([]);
  const [failedNotes, setFailedNotes] = useState<FailedNote[]>([]);
  const [audioClips, setAudioClips] = useState<AudioClip[]>([]);
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [openRecordId, setOpenRecordId] = useState<string | null>(null);
  const [serverMetrics, setServerMetrics] = useState<MetricsResponse | null>(null);
  const [serverMetricsError, setServerMetricsError] = useState(false);
  const [serverQuality, setServerQuality] = useState<QualityResponse | null>(null);
  const [fedLexicon, setFedLexicon] = useState<FedLexicon | null>(null);
  const [fedError, setFedError] = useState(false);
  const [learning, setLearning] = useState<LearningState>(EMPTY_LEARNING);
  const [sharing, setSharingState] = useState(() => isSharing());

  const copy = copyFor(state.lang);

  // WF-B2: a returning patient gets one short line built only from stored values.
  const priorLine = useMemo(() => {
    const value = (name: string) => {
      const raw = state.fields.find((entry) => entry.field.name === name)?.value;
      return typeof raw === "string" && raw.trim() ? raw : null;
    };
    return buildPriorVisitLine(
      localRecords,
      value("name"),
      value("village"),
      state.lang,
      isoToday(),
    );
  }, [localRecords, state.fields, state.lang]);

  // WF-C2: Home's one card, at most two checks, always local and deterministic.
  const checkToday = useMemo(
    () => buildCheckToday(patients, localRecords, isoToday(), state.lang),
    [patients, localRecords, state.lang],
  );

  useEffect(() => {
    void loadLearning().then(setLearning);
  }, []);

  // The reducer's state is what async callbacks must read, not the render closure.
  const stateRef = useRef<VisitState>(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const targetRef = useRef<CaptureTarget>("visit");

  /* ---------- health and connectivity ---------- */

  const checkHealth = useCallback(() => {
    let cancelled = false;
    setHealth("checking");
    fetchHealth()
      .then(() => {
        if (!cancelled) setHealth("connected");
      })
      .catch(() => {
        if (!cancelled) setHealth("unreachable");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => checkHealth(), [checkHealth]);

  // Capabilities are optional and never gate the app: on any failure the default is
  // "AI assist: key not set" and the browser recogniser stays.
  useEffect(() => {
    let cancelled = false;
    fetchCapabilities()
      .then((value) => {
        if (!cancelled) setCapabilities(value);
      })
      .catch(() => {
        if (!cancelled) setCapabilities(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const syncNow = useCallback(async () => {
    setSyncState("syncing");
    const outcome = await syncQueue(store, postSync);
    setSyncState(outcome.ok ? "ok" : "failed");

    // The Saved screen asked whether the queue is empty; answer with the queue.
    let remaining = 0;
    try {
      remaining = (await store.queue()).length;
    } catch {
      remaining = 1;
    }
    dispatch({ type: "SYNC_SETTLED", pending: remaining > 0 });

    return outcome;
  }, [store]);

  const refreshLocal = useCallback(async () => {
    try {
      setLocalRecords(await store.all());
    } catch {
      setLocalRecords([]);
    }
  }, [store]);

  const refreshFailed = useCallback(async () => {
    try {
      setFailedNotes(await store.failed());
    } catch {
      setFailedNotes([]);
    }
  }, [store]);

  const refreshAudio = useCallback(async () => {
    try {
      setAudioClips(await audioStore.all());
    } catch {
      setAudioClips([]);
    }
  }, [audioStore]);

  useEffect(() => {
    void refreshFailed();
  }, [refreshFailed]);

  useEffect(() => {
    void refreshAudio();
  }, [refreshAudio]);

  /**
   * Pull this account's records from HF into the offline cache. Only missing ids
   * are inserted: a local pending copy is never overwritten by an older server row.
   */
  const pullRemote = useCallback(async () => {
    try {
      const remote = await fetchRecords();
      await mergeRemoteRecords(store, remote.records);
      await refreshLocal();
    } catch {
      // Offline or signed out: the local cache remains the view.
    }
  }, [store, refreshLocal]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.onLine) return;
    void pullRemote();
    const onVisible = () => {
      if (document.visibilityState === "visible" && navigator.onLine) void pullRemote();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [pullRemote]);

  /**
   * Load the device-local patient cache. The one-time migration only runs when
   * there is no cache yet, so an explicit patient edit is never overwritten by
   * old visit records.
   */
  const refreshPatients = useCallback(async () => {
    try {
      let rows = await patientStore.all(workerId);
      if (rows.length === 0) {
        const records = await store.all();
        if (records.length > 0) {
          const migrated = migratePatients(records, workerId);
          for (const patient of migrated.patients) await patientStore.save(patient);
          for (const record of records) {
            const patientId = migrated.byRecord.get(record.id);
            if (patientId && record.patient_id !== patientId) {
              await store.save({ ...record, patient_id: patientId });
            }
          }
          rows = migrated.patients;
        }
      }
      setPatients(rows);
    } catch {
      setPatients([]);
    }
  }, [patientStore, store, workerId]);

  // Reload the lists whenever the screens or the flow could have changed them.
  useEffect(() => {
    void refreshLocal();
    void refreshPatients();
  }, [refreshLocal, refreshPatients, view, state.phase]);

  useEffect(() => {
    if (view !== "metrics") return;

    let cancelled = false;
    fetchMetrics()
      .then((metrics) => {
        if (!cancelled) {
          setServerMetrics(metrics);
          setServerMetricsError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setServerMetrics(null);
          setServerMetricsError(true);
        }
      });
    fetchQuality()
      .then((quality) => {
        if (!cancelled) setServerQuality(quality);
      })
      .catch(() => {
        if (!cancelled) setServerQuality(null);
      });
    fetchFedLexicon()
      .then((lexicon) => {
        if (!cancelled) {
          setFedLexicon(lexicon);
          setFedError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFedLexicon(null);
          setFedError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [view, syncState, state.phase]);

  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      // Reconnecting is the moment the queue is worth flushing.
      void syncNow();
    };
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [syncNow]);

  /* ---------- speech ---------- */

  const handleResult = useCallback((result: RecognitionResult) => {
    const current = stateRef.current;

    setCapture(
      transcriptExport({
        text: result.transcript,
        alternatives: result.alternatives,
        confidence: result.confidence,
        lang: current.lang,
      }),
    );

    if (targetRef.current === "answer") {
      setAnswerVoiceFailed(false);
      const readback = current.plan[current.index];
      if (!readback) return;
      const field = current.fields.find((entry) => entry.field.name === readback.field);
      const request: AnswerRequest = {
        field: readback.field,
        current_value: field?.value ?? null,
        utterance: result.transcript,
        lang: current.lang,
      };
      classifyAnswer(request)
        .then((answer) =>
          dispatch({
            type: "ANSWER",
            intent: answer.intent,
            value: answer.value ?? undefined,
            display: answer.display ?? undefined,
          }),
        )
        .catch(() => dispatch({ type: "ANSWER", intent: "unclear" }));
      return;
    }

    if (stateRef.current.phase !== "listening") return;

    // Keep every phrase. The browser ends a session at the first pause; submitting
    // there would cut the worker off mid-thought. Done is the worker's decision.
    heardRef.current = [...heardRef.current, result];
    setHeard(heardRef.current.map((part) => part.transcript).join(" "));
  }, []);

  const {
    start: startVisitAudio,
    stop: stopVisitAudio,
    cancel: cancelVisitAudio,
  } = useVisitAudioRecorder();

  /**
   * Send the same clip to the cloud engine and compare the name it heard with
   * the one the browser reported. A disagreement is only ever shown, never applied.
   */
  const compareHeardNames = useCallback(
    (blob: Blob | null, browserText: string) => {
      if (!blob || !browserText.trim() || !capabilities?.stt) return;
      transcribeAudio(blob, stateRef.current.lang, browserText)
        .then((result) => {
          const check = result.name_check;
          if (check && !check.agree && check.browser_name && check.whisper_name) {
            setNameCheck(check);
          }
        })
        .catch(() => {
          // A failed check is silent: the visit already has its own transcript.
        });
    },
    [capabilities],
  );

  const handleFailure = useCallback((reason: SpeechFailure) => {
    // A failed answer-by-voice must never move the visit. Treating it like a failed
    // visit capture used to drop the worker to idle and lose the whole record.
    if (targetRef.current === "answer" && stateRef.current.phase === "verifying") {
      setAnswerVoiceFailed(true);
      return;
    }

    // A network or microphone failure after some phrases must not throw them away.
    if (
      targetRef.current === "visit" &&
      stateRef.current.phase === "listening" &&
      heardRef.current.length > 0
    ) {
      const combined = combineCaptures(heardRef.current);
      heardRef.current = [];
      setHeard("");
      void stopVisitAudio().then((blob) => compareHeardNames(blob, combined.transcript));
      dispatch({
        type: "TRANSCRIPT",
        transcript: combined.transcript,
        alternatives: combined.alternatives,
        confidence: combined.confidence,
      });
      return;
    }

    dispatch({ type: "SPEECH_FAILED", reason });
  }, [compareHeardNames, stopVisitAudio]);

  const handleCloudAudio = useCallback((blob: Blob) => {
    setCloudBusy(true);
    setCloudError(false);
    transcribeAudio(blob, stateRef.current.lang)
      .then((result) =>
        dispatch({
          type: "CLOUD_TRANSCRIPT",
          transcript: result.text,
          confidence: result.asr_confidence ?? undefined,
        }),
      )
      .catch(() => setCloudError(true))
      .finally(() => setCloudBusy(false));
  }, []);

  const recognition = useSpeechRecognition({
    lang: state.lang,
    onResult: handleResult,
    onFailure: handleFailure,
  });

  const speech = useSpeechSynthesis(state.lang);

  /* ---------- extraction ---------- */

  const { phase, transcript, alternatives, asrConfidence, lang, noise } = state;

  useEffect(() => {
    if (phase !== "processing") return;

    let cancelled = false;
    extractVisit({
      transcript,
      alternatives,
      asr_confidence: asrConfidenceForRequest(asrConfidence),
      lang,
      noise_level: noise,
      today: isoToday(),
      // The newest saved visit is the only one that could be this patient; the
      // server checks the name and village and ignores it otherwise.
      prior: priorFromRecord(localRecords[0]) ?? undefined,
      lexicon_hints: hintsFor(learning),
    })
      .then((response) => {
        if (!cancelled) dispatch({ type: "EXTRACT_SUCCEEDED", response });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const current = stateRef.current;

        // WF-F2: only an unreachable server earns the tiny digit fallback. A
        // validation/auth rejection (4xx) must not be treated as offline.
        const unreachable = !(error instanceof ApiError) || error.status >= 500;
        if (unreachable) {
          const fallback = extractOfflineLite(current.transcript);
          if (fallback) {
            dispatch({ type: "EXTRACT_SUCCEEDED", response: fallback });
            return;
          }
        }

        // WF-F1: the raw note is kept locally for review. Nothing is sent to the
        // server on this path; the worker decides whether to retry or delete it.
        if (current.transcript.trim()) {
          const note = buildFailedNote({
            transcript: current.transcript,
            alternatives: current.alternatives,
            lang: current.lang,
            noise: current.noise,
            asrConfidence: current.asrConfidence ?? null,
            workerId,
          });
          void store
            .saveFailed(note)
            .then(refreshFailed)
            .catch(() => undefined);
        }
        dispatch({ type: "EXTRACT_FAILED", message: "request failed" });
      });

    return () => {
      cancelled = true;
    };
  }, [
    phase,
    transcript,
    alternatives,
    asrConfidence,
    lang,
    noise,
    localRecords,
    learning,
    store,
    refreshFailed,
    workerId,
  ]);

  // WF-F2: once online, re-run the real extractor while the visit is still on
  // review. Its values replace the offline-lite ones and the field list stays
  // deduplicated; a failure leaves the limited local result in place.
  const offlineLiteActive = state.fields.some((entry) =>
    entry.field.reasons.includes("offline_lite"),
  );
  useEffect(() => {
    if (!offlineLiteActive || state.phase !== "review" || !online) return;
    let cancelled = false;
    void extractVisit({
      transcript: state.transcript,
      alternatives: state.alternatives,
      asr_confidence: asrConfidenceForRequest(state.asrConfidence),
      lang: state.lang,
      noise_level: state.noise,
      today: isoToday(),
      prior: priorFromRecord(localRecords[0]) ?? undefined,
      lexicon_hints: hintsFor(learning),
    })
      .then((response) => {
        if (cancelled) return;
        dispatch({
          type: "EXTRACT_MERGED",
          response: mergeServerExtraction(
            {
              fields: stateRef.current.fields.map((entry) => entry.field),
              readback_plan: stateRef.current.plan,
            },
            response,
          ),
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [
    offlineLiteActive,
    online,
    state.phase,
    state.transcript,
    state.alternatives,
    state.asrConfidence,
    state.lang,
    state.noise,
    localRecords,
    learning,
  ]);

  /* ---------- spoken read-back ---------- */

  const readback = currentReadback(state);
  const question = readback
    ? state.lang === "en"
      ? readback.prompt_en
      : readback.prompt_hinglish
    : "";
  const why = readback
    ? state.lang === "en"
      ? (readback.why_en ?? "")
      : (readback.why_hinglish ?? "")
    : "";
  const { available: voiceAvailable, speak } = speech;

  useEffect(() => {
    if (state.phase !== "verifying" || state.mode !== "speaking" || !readback) return;

    // If the machine has no voice for this language, the question is already large
    // on screen; the flow must still continue rather than wait for audio.
    if (voiceAvailable) speak(question);
    dispatch({ type: "PROMPT_SPOKEN" });
  }, [state.phase, state.mode, readback, question, voiceAvailable, speak]);

  /* ---------- danger re-check on the confirmed values ---------- */

  useEffect(() => {
    if (state.phase !== "checking") return;

    const confirmed: Record<string, unknown> = {};
    for (const entry of state.fields) confirmed[entry.field.name] = entry.value;
    const visitKind = state.visitKind;

    let cancelled = false;

    void (async () => {
      try {
        const result = await checkDanger({ fields: confirmed, visit_kind: visitKind });
        if (!cancelled) {
          dispatch({ type: "DANGER_RECHECKED", alerts: result.danger_alerts });
        }
      } catch {
        // The re-check is an addition, not a gate: if it cannot run, keep the alerts
        // from extraction rather than holding the visit hostage to the network.
        if (!cancelled) {
          dispatch({ type: "DANGER_RECHECKED", alerts: stateRef.current.alerts });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [state.phase, state.fields, state.visitKind]);

  /* ---------- saving ---------- */

  useEffect(() => {
    if (state.phase !== "saving") return;

    const current = stateRef.current;
    const duration = visitStartedAt.current === null ? null : Date.now() - visitStartedAt.current;
    visitStartedAt.current = null;

    let cancelled = false;

    void (async () => {
      const record = buildVisitRecord(current, duration);

      // A summary is written for every visit. If the optional model is slow or
      // absent the record is still saved; three seconds is the whole budget.
      const values: Record<string, unknown> = {};
      for (const entry of current.fields) values[entry.field.name] = entry.value;
      try {
        const summarized = await Promise.race([
          fetchSummary(values, current.visitKind, current.transcript, current.lang),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
        ]);
        if (summarized) record.summary = summarized.summary;
      } catch {
        // Saving must never wait on the summary.
      }

      // B1: link this visit to a local patient on a unique match, or create a
      // patient when name and village are present. Ambiguous names are left
      // unlinked rather than guessed.
      try {
        const known = await patientStore.all(workerId);
        const match = findForInput(known, inputFromVisit(record), workerId);
        if (match.kind === "one") {
          const existing = match.patients[0]!;
          const updated = mergePatient(existing, inputFromVisit(record), record.saved_at);
          await patientStore.save(updated);
          record.patient_id = updated.id;
        } else if (match.kind === "none") {
          const created = createPatient(inputFromVisit(record), workerId, record.saved_at);
          if (created) {
            await patientStore.save(created);
            record.patient_id = created.id;
          }
        }
      } catch {
        // A patient-cache failure must not lose the visit itself.
      }

      try {
        await store.save(record);
        await store.enqueue({ id: record.id, queued_at: record.saved_at });
        // FED-1: corrections on this visit become local hints for the next one.
        void rememberVisit(current.fields).then((next) => {
          setLearning(next);
          // FED-2: off by default; only an explicit opt-in posts anything.
          if (isSharing()) void postFedReport(reportFor(next.corrections)).catch(() => undefined);
        });
      } catch {
        // Storing failed (private browsing, quota). The flow still finishes; the
        // queue check below decides what the Saved screen may claim.
      }

      if (typeof navigator !== "undefined" && navigator.onLine) {
        await syncNow();
      }

      let stillPending = true;
      try {
        stillPending = (await store.queue()).length > 0;
      } catch {
        stillPending = true;
      }

      if (!cancelled) dispatch({ type: "SAVE_DONE", pendingSync: stillPending });
    })();

    return () => {
      cancelled = true;
    };
  }, [state.phase, store, patientStore, workerId, syncNow, refreshPatients]);

  /* ---------- failed notes ---------- */

  const retryFailedNote = useCallback(
    (note: FailedNote) => {
      dispatch({
        type: "RETRY_NOTE",
        transcript: note.transcript,
        ...(note.alternatives.length > 0 ? { alternatives: note.alternatives } : {}),
        ...(note.asr_confidence !== null ? { confidence: note.asr_confidence } : {}),
        lang: note.lang,
        noise: note.noise_level,
      });
      setView("visit");
      void store
        .deleteFailed(note.id)
        .then(refreshFailed)
        .catch(() => undefined);
    },
    [store, refreshFailed],
  );

  const deleteFailedNote = useCallback(
    (note: FailedNote) => {
      void store
        .deleteFailed(note.id)
        .then(refreshFailed)
        .catch(() => undefined);
    },
    [store, refreshFailed],
  );

  /* ---------- local audio queue (WF-F3) ---------- */

  const saveAudioClip = useCallback(
    (blob: Blob, durationMs: number | null) => {
      const clip = buildAudioClip({
        blob,
        durationMs,
        lang: stateRef.current.lang,
        workerId,
      });
      setAudioError(false);
      void audioStore
        .save(clip)
        .then(refreshAudio)
        .catch(() => setAudioError(true));
    },
    [audioStore, refreshAudio, workerId],
  );

  const deleteAudioClip = useCallback(
    (clip: AudioClip) => {
      setAudioError(false);
      void audioStore
        .delete(clip.id)
        .then(refreshAudio)
        .catch(() => setAudioError(true));
    },
    [audioStore, refreshAudio],
  );

  const transcribeAudioClip = useCallback(
    (clip: AudioClip) => {
      // F3: no key means no cloud path. The clip stays available for manual review.
      if (!capabilities?.stt) {
        setAudioError(true);
        return;
      }
      setAudioBusy(true);
      setAudioError(false);
      transcribeAudio(clip.blob, clip.lang)
        .then((result) => {
          // The clip has been processed; remove the blob before starting extraction.
          void audioStore
            .delete(clip.id)
            .then(refreshAudio)
            .catch(() => undefined);
          dispatch({
            type: "CLOUD_TRANSCRIPT",
            transcript: result.text,
            confidence: result.asr_confidence ?? undefined,
          });
          setView("visit");
        })
        .catch(() => setAudioError(true))
        .finally(() => setAudioBusy(false));
    },
    [audioStore, capabilities, refreshAudio],
  );

  /* ---------- records ---------- */

  const editStoredRecord = useCallback(
    async (
      record: VisitRecord,
      patch: {
        fields: RecordField[];
        summary: string;
        corrections: number;
        conditions_active?: string[];
        open_issues?: VisitRecord["open_issues"];
      },
    ) => {
      const updated: VisitRecord = {
        ...record,
        fields: patch.fields,
        summary: patch.summary,
        corrections: patch.corrections,
      };
      if (patch.conditions_active !== undefined) {
        updated.conditions_active = patch.conditions_active;
      }
      if (patch.open_issues !== undefined) {
        updated.open_issues = patch.open_issues;
      }
      try {
        await store.save(updated);
        setLocalRecords((current) =>
          current.map((entry) => (entry.id === record.id ? updated : entry)),
        );
      } catch {
        // The edit stays on screen even if the device refuses storage.
      }
      updateRecord(record.id, {
        fields: patch.fields,
        summary: patch.summary,
        corrections: patch.corrections,
        ...(patch.conditions_active !== undefined
          ? { conditions_active: patch.conditions_active }
          : {}),
        ...(patch.open_issues !== undefined ? { open_issues: patch.open_issues } : {}),
      }).catch(() => {
        // Offline: the local copy is the source of truth until the next sync.
      });
    },
    [store],
  );

  /* ---------- spoken fallbacks ---------- */

  const lastSpoken = useRef("");

  useEffect(() => {
    const reason =
      state.phase === "error" && state.error?.reason === "no-speech"
        ? "no-speech"
        : state.phase === "review" && state.fields.length === 0
          ? "no-fields"
          : null;
    if (!reason) return;

    const message = reason === "no-speech" ? copy.noSpeechSpoken : copy.nothingFoundSpoken;
    const key = `${reason}:${state.transcript}`;
    if (lastSpoken.current === key) return;
    lastSpoken.current = key;
    if (voiceAvailable) speak(message);
  }, [
    state.phase,
    state.error,
    state.fields.length,
    state.transcript,
    copy,
    voiceAvailable,
    speak,
  ]);

  /* ---------- actions ---------- */

  const startListening = () => {
    targetRef.current = "visit";
    visitStartedAt.current = Date.now();
    heardRef.current = [];
    setHeard("");
    setNameCheck(null);
    dispatch({ type: "START_LISTENING" });
    // A second silent capture runs beside the browser recogniser, so the same
    // clip can be checked by the cloud engine. It is skipped without a key.
    if (capabilities?.stt) startVisitAudio();
    // Keep the mic open across pauses; the worker decides when the note is complete.
    // A relaxed speaker may take a moment before the first word.
    recognition.start({ keepListening: true, noSpeechMs: 10000 });
  };

  const finishListening = () => {
    if (stateRef.current.phase !== "listening") return;

    const combined = combineCaptures(heardRef.current, recognition.interim);
    heardRef.current = [];
    setHeard("");
    recognition.stop();

    if (!combined.transcript) {
      cancelVisitAudio();
      dispatch({ type: "SPEECH_FAILED", reason: "no-speech" });
      return;
    }

    void stopVisitAudio().then((blob) => compareHeardNames(blob, combined.transcript));
    dispatch({
      type: "TRANSCRIPT",
      transcript: combined.transcript,
      alternatives: combined.alternatives,
      confidence: combined.confidence,
    });
  };

  const submitText = (text: string) => {
    visitStartedAt.current ??= Date.now();
    dispatch({ type: "SUBMIT_TEXT", transcript: text });
  };

  const answerByVoice = () => {
    setAnswerVoiceFailed(false);
    targetRef.current = "answer";
    recognition.start();
  };

  const cancel = () => {
    recognition.stop();
    cancelVisitAudio();
    setNameCheck(null);
    speech.cancel();
    targetRef.current = "visit";
    heardRef.current = [];
    setHeard("");
    dispatch({ type: "CANCEL" });
  };

  const onNoise = (next: NoiseLevel) => dispatch({ type: "SET_NOISE", noise: next });

  const toggleDebug = () => {
    const next = !debugOn;
    setDebugOn(next);
    setDebugEnabled(next);
  };

  const debugPanel =
    debugOn && (state.phase === "idle" || state.phase === "error") ? (
      <div className="debugwrap">
        <DebugTranscript
          capture={capture}
          label="Last capture"
          copyLabel={copy.copyJson}
          copiedLabel={copy.copied}
        />
        <button type="button" className="linkbtn" onClick={toggleDebug}>
          {copy.debug}: off
        </button>
      </div>
    ) : null;

  const homeProps = {
    state,
    copy,
    health,
    online,
    micSupported: recognition.supported,
    onStart: startListening,
    onSample: submitText,
    onSubmitText: submitText,
    onNoise,
    capabilities,
    cloudBusy,
    cloudError,
    onCloudAudio: handleCloudAudio,
    audioClips,
    audioBusy,
    audioError,
    onSaveAudioClip: saveAudioClip,
    onTranscribeAudioClip: transcribeAudioClip,
    onDeleteAudioClip: deleteAudioClip,
    checkToday,
    onCheckToday: (item: CheckTodayItem) => {
      if (item.recordId) {
        setOpenRecordId(item.recordId);
        setView("records");
      } else {
        setView("visit");
      }
    },
    debug: debugPanel,
  };

  let screen: JSX.Element;
  switch (state.phase) {
    case "listening":
      screen = (
        <Listening
          copy={copy}
          heard={heard}
          interim={recognition.interim}
          onDone={finishListening}
          onCancel={cancel}
        />
      );
      break;

    case "processing":
      screen = <Working label={copy.processing} />;
      break;

    case "review":
      screen = (
        <Review
          state={state}
          copy={copy}
          priorLine={priorLine.hasContent ? priorLine : null}
          nameCheck={nameCheck}
          onPickName={(value) => {
            dispatch({ type: "EDIT_FIELD", field: "name", value, display: value });
            setNameCheck(null);
          }}
          onDismissNameCheck={() => setNameCheck(null)}
          onContinue={() => dispatch({ type: "CONTINUE_REVIEW" })}
          onCancel={cancel}
          onSaveField={(name, value, display) =>
            dispatch({ type: "EDIT_FIELD", field: name, value, display })
          }
          onSetNextVisit={(date) => dispatch({ type: "SET_NEXT_VISIT", date })}
          onSetLocation={(location) =>
            dispatch({ type: "SET_LOCAL_LOCATION", location })
          }
          onRetry={(text) => dispatch({ type: "RETRY_TEXT", transcript: text })}
          onResolveCondition={(code) => dispatch({ type: "RESOLVE_CONDITION", code })}
          onRestoreCondition={(code) => dispatch({ type: "RESTORE_CONDITION", code })}
          onResolveIssue={(issue) => dispatch({ type: "RESOLVE_OPEN_ISSUE", code: issue.code })}
          onRestoreIssue={(issue) => dispatch({ type: "RESTORE_OPEN_ISSUE", issue })}
          onSnoozeIssue={(issue) => dispatch({ type: "SNOOZE_OPEN_ISSUE", code: issue.code })}
        />
      );
      break;

    case "verifying":
      screen = (
        <Verify
          state={state}
          copy={copy}
          micSupported={recognition.supported}
          voiceAvailable={voiceAvailable}
          onSpeakAgain={() => (voiceAvailable ? speak(question) : undefined)}
          onWhy={() => (voiceAvailable && why ? speak(why) : undefined)}
          onSkip={(reason) =>
            dispatch({ type: "SKIP_FIELD", field: readback?.field ?? "", reason })
          }
          onYes={() => dispatch({ type: "ANSWER", intent: "confirm" })}
          onNo={() => dispatch({ type: "ANSWER", intent: "reject" })}
          onAnswerVoice={answerByVoice}
          voiceError={answerVoiceFailed}
          onKeypad={() =>
            readback ? dispatch({ type: "OPEN_KEYPAD", field: readback.field }) : undefined
          }
          onCorrect={(value, display) =>
            dispatch({ type: "ANSWER", intent: "correct", value, display })
          }
          onCancel={cancel}
        />
      );
      break;

    case "keypad":
      screen = (
        <KeypadScreen
          key={state.keypadField ?? "keypad"}
          state={state}
          copy={copy}
          onSubmit={(field, value, display) =>
            dispatch({ type: "KEYPAD_SUBMIT", field, value, display })
          }
          onBack={() => dispatch({ type: "CLOSE_KEYPAD" })}
          onCancel={cancel}
        />
      );
      break;

    case "danger":
      screen = (
        <DangerScreen
          state={state}
          copy={copy}
          onContinue={() => {
            speech.cancel();
            dispatch({ type: "DANGER_CONTINUE" });
          }}
        />
      );
      break;

    case "checking":
      screen = <Working label={copy.processing} />;
      break;

    case "saving":
      screen = <Working label={copy.savedTitle} />;
      break;

    case "saved":
      screen = (
        <Saved
          state={state}
          copy={copy}
          syncState={syncState}
          onSyncNow={() => void syncNow()}
          onNewVisit={() => {
            speech.cancel();
            dispatch({ type: "RESET" });
          }}
        />
      );
      break;

    case "idle":
    case "error":
    default:
      screen = <Home {...homeProps} />;
      break;
  }

  const midFlow = state.phase !== "idle" && state.phase !== "error" && state.phase !== "saved";

  let content = screen;
  if (!midFlow && view === "tracker") {
    content = (
      <Tracker
        records={localRecords}
        patients={patients}
        lang={state.lang}
        copy={copy}
        onStartVisit={() => setView("visit")}
        onStartPatient={() => setView("visit")}
        onOpenSummary={() => setView("summary")}
      />
    );
  }
  if (!midFlow && view === "summary") {
    content = (
      <Summary
        records={localRecords}
        patients={patients}
        lang={state.lang}
        onBack={() => setView("tracker")}
      />
    );
  }
  if (!midFlow && view === "records") {
    content = (
      <Records
        records={localRecords}
        copy={copy}
        syncState={syncState}
        initialOpenId={openRecordId}
        onSyncNow={() => {
          void syncNow().then(refreshLocal);
        }}
        onRefresh={() => void refreshLocal()}
        failedNotes={failedNotes}
        onRetryFailed={retryFailedNote}
        onDeleteFailed={deleteFailedNote}
        onEdit={(record, patch) => void editStoredRecord(record, patch)}
      />
    );
  }
  if (!midFlow && view === "help") {
    content = <Help lang={state.lang} />;
  }
  if (!midFlow && view === "under") {
    content = (
      <UnderTheHood
        initialText={copy.scriptExample}
        onRun={(transcript) =>
          extractVisit({
            transcript,
            lang: state.lang,
            noise_level: state.noise,
            today: isoToday(),
            asr_confidence: 0.95,
            trace: true,
          })
        }
      />
    );
  }
  if (!midFlow && view === "metrics") {
    content = (
      <Metrics
        session={sessionMetrics(localRecords)}
        server={serverMetrics}
        serverError={serverMetricsError}
        quality={serverQuality}
        fed={fedLexicon}
        fedError={fedError}
        learned={learnedCount(learning)}
        sharing={sharing}
        onToggleSharing={() => {
          setSharing(!sharing);
          setSharingState(!sharing);
        }}
        onForgetLearning={() => {
          void forgetLearning().then(() => setLearning(EMPTY_LEARNING));
        }}
        copy={copy}
        onRefresh={() => {
          void refreshLocal();
          setServerMetricsError(false);
          fetchMetrics()
            .then((metrics) => {
              setServerMetrics(metrics);
              setServerMetricsError(false);
            })
            .catch(() => setServerMetricsError(true));
          fetchQuality()
            .then(setServerQuality)
            .catch(() => setServerQuality(null));
          fetchFedLexicon()
            .then((lexicon) => {
              setFedLexicon(lexicon);
              setFedError(false);
            })
            .catch(() => {
              setFedLexicon(null);
              setFedError(true);
            });
        }}
      />
    );
  }

  // The helper always knows which screen it is opened from, so its answer is
  // about what is on the screen rather than a generic tour.
  const chatScreen =
    state.phase === "idle" || state.phase === "error" ? view : state.phase;

  return (
    <main className="app">
      <header className="app__head">
        <div className="brand">
          <img className="brand__mark" src="/icon.svg" alt="" aria-hidden="true" />
          <span className="brand__text">ASHA-Voice</span>
        </div>

        <InstallApp lang={state.lang} />

        {!midFlow ? (
          <nav className="nav" aria-label={copy.tabVisit}>
            {(
              [
                ["visit", copy.tabVisit],
                ["tracker", copy.tabTracker],
                ["records", copy.tabRecords],
                ["metrics", copy.tabMetrics],
                ["under", copy.tabUnder],
                ["help", copy.tabHelp],
              ] as [View, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className="nav__tab"
                aria-current={view === id ? "page" : undefined}
                onClick={() => {
                  if (id === "records") setOpenRecordId(null);
                  setView(id);
                }}
              >
                {label}
              </button>
            ))}
          </nav>
        ) : null}
      </header>

      <div className="shell__body">{content}</div>

      <ChatWidget
        lang={state.lang}
        screen={chatScreen}
        phase={state.phase}
        focus={readback?.field ?? ""}
      />
    </main>
  );
}
