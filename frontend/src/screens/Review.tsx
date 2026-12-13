import { useMemo, useState, type FormEvent } from "react";

import {
  isoToday,
  type Lang,
  type LocalLocation,
  type NameCheck,
  type OpenIssue,
} from "../api/types";
import StatusBadge from "../components/StatusBadge";
import IssueChips from "../components/IssueChips";
import LocationCheck from "../components/LocationCheck";
import ManualForm from "../components/ManualForm";
import PriorVisitLine from "../components/PriorVisitLine";
import { initialManualDraft, manualFieldsFor } from "../lib/manualForm";
import type { PriorVisitLine as PriorLine } from "../lib/priorVisit";
import { fieldLabel, type Copy } from "../i18n";
import { parseCorrection } from "../lib/corrections";
import { isIsoDate } from "../lib/dates";
import { offlineLiteNotice } from "../lib/offlineLite";
import type { VisitState } from "../state/visitMachine";

export interface ReviewProps {
  state: VisitState;
  copy: Copy;
  /** WF-B2: one line for a matched return; null on a first visit. */
  priorLine?: PriorLine | null;
  /** Both engines named someone and the names differ. */
  nameCheck?: NameCheck | null;
  /** Store the name the worker picked. */
  onPickName?: (value: string) => void;
  onDismissNameCheck?: () => void;
  onContinue: () => void;
  onCancel: () => void;
  /** Persist one corrected value. The keypad and the voice answer use it too. */
  onSaveField: (name: string, value: unknown, display: string) => void;
  /** Set or clear the next survey date. `null` means no deadline. */
  onSetNextVisit: (date: string | null) => void;
  /** WF-C4: local-only location captured on the full form. */
  onSetLocation: (location: LocalLocation | null) => void;
  /** Re-run extraction on an edited transcript when nothing was found. */
  onRetry: (transcript: string) => void;
  onResolveCondition: (code: string) => void;
  onRestoreCondition: (code: string) => void;
  onResolveIssue: (issue: OpenIssue) => void;
  onRestoreIssue: (issue: OpenIssue) => void;
  onSnoozeIssue: (issue: OpenIssue) => void;
}

/**
 * The engine chip, as one of four states.
 *
 * `state.engine` is the response's own string: "rules", "rules+llm",
 * "rules+gliner" or "rules+gliner+llm". The semantic tier is named here so a
 * visit where GLiNER decided something does not read as plain "Rules".
 */
function engineChip(engine: string, copy: Copy): { icon: string; label: string } {
  const semantic = engine.includes("gliner");
  const model = engine.includes("llm");
  if (semantic && model) {
    return { icon: "✦", label: copy.engineSemanticAi };
  }
  if (semantic) {
    return { icon: "◇", label: copy.engineSemantic };
  }
  if (model) {
    return { icon: "✦", label: copy.engineAi };
  }
  return { icon: "✓", label: copy.engineRules };
}

/** Words for the two-engine name check, kept beside the screen that shows it. */
function nameCheckCopy(lang: Lang) {
  if (lang === "en") {
    return {
      title: "The two voices heard different names",
      hint: "Both heard this clip. Check the patient's name before you continue.",
      browser: "Phone heard",
      whisper: "Cloud heard",
      ask: "Which name is right?",
      keep: "Neither: keep what is written",
    };
  }
  if (lang === "hi") {
    return {
      title: "दोनों ने अलग नाम सुना",
      hint: "दोनों ने यही आवाज़ सुनी। आगे बढ़ने से पहले नाम देख लें।",
      browser: "फ़ोन ने सुना",
      whisper: "क्लाउड ने सुना",
      ask: "कौन सा नाम सही है?",
      keep: "कोई नहीं: जो लिखा है वही रखें",
    };
  }
  return {
    title: "Dono awaaz ne alag naam suna",
    hint: "Dono ne yahi clip suni. Aage badhne se pehle naam check kar lein.",
    browser: "Phone ne suna",
    whisper: "Cloud ne suna",
    ask: "Kaunsa naam sahi hai?",
    keep: "Dono nahi: jo likha hai wahi rakhein",
  };
}

export default function Review({
  state,
  copy,
  priorLine = null,
  nameCheck = null,
  onPickName,
  onDismissNameCheck,
  onContinue,
  onCancel,
  onSaveField,
  onSetNextVisit,
  onSetLocation,
  onRetry,
  onResolveCondition,
  onRestoreCondition,
  onResolveIssue,
  onRestoreIssue,
  onSnoozeIssue,
}: ReviewProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [transcript, setTranscript] = useState(state.transcript);
  const [retryError, setRetryError] = useState(false);

  const manualFields = useMemo(
    () => manualFieldsFor(state.visitKind, state.fields.map((entry) => entry.field)),
    [state.visitKind, state.fields],
  );
  const manualInitial = useMemo(
    () => initialManualDraft(state.fields, state.conditionsActive),
    [state.fields, state.conditionsActive],
  );
  const offlineLite = state.fields.some((entry) =>
    entry.field.reasons.includes("offline_lite"),
  );
  const nameWords = nameCheckCopy(state.lang as Lang);

  // The next survey date is an ordinary stored field, edited here as a date picker.
  // Extractors may fill it from speech; the worker can always set or clear it.
  const storedNext = state.fields.find((entry) => entry.field.name === "next_visit");
  const storedNextValue =
    storedNext && typeof storedNext.value === "string" && isIsoDate(storedNext.value)
      ? storedNext.value
      : "";
  const [nextDraft, setNextDraft] = useState(storedNextValue);
  const [nextDirty, setNextDirty] = useState(false);
  const [nextInvalid, setNextInvalid] = useState(false);
  const nextValue = nextDirty ? nextDraft : storedNextValue;

  const saveNext = (event: FormEvent) => {
    event.preventDefault();
    if (!nextValue) {
      onSetNextVisit(null);
      setNextDirty(false);
      setNextInvalid(false);
      return;
    }
    if (!isIsoDate(nextValue) || nextValue < isoToday()) {
      setNextInvalid(true);
      return;
    }
    onSetNextVisit(nextValue);
    setNextDirty(false);
    setNextInvalid(false);
  };

  const clearNext = () => {
    onSetNextVisit(null);
    setNextDraft("");
    setNextDirty(false);
    setNextInvalid(false);
  };

  const startEdit = (name: string, display: string) => {
    setEditing(name);
    setDraft(display);
    setRetryError(false);
  };

  const saveEdit = (event: FormEvent, name: string) => {
    event.preventDefault();
    const parsed = parseCorrection(name, draft);
    if (!parsed) {
      setRetryError(true);
      return;
    }
    onSaveField(name, parsed.value, parsed.display);
    setEditing(null);
  };

  const retry = () => {
    if (!transcript.trim()) {
      setRetryError(true);
      return;
    }
    onRetry(transcript);
  };

  if (manualOpen) {
    return (
      <ManualForm
        fields={manualFields}
        initial={manualInitial}
        initialLocation={state.localLocation}
        lang={state.lang as Lang}
        copy={copy}
        onApply={(entries, location) => {
          onSetLocation(location);
          for (const entry of entries) {
            onSaveField(entry.name, entry.value, entry.display);
          }
          const conditions = entries.find((entry) => entry.name === "conditions");
          if (conditions && Array.isArray(conditions.value)) {
            const next = conditions.value.map(String);
            for (const code of state.conditionsActive) {
              if (!next.includes(code)) onResolveCondition(code);
            }
            for (const code of next) {
              if (!state.conditionsActive.includes(code)) onRestoreCondition(code);
            }
          }
          setManualOpen(false);
        }}
        onClose={() => setManualOpen(false)}
      />
    );
  }

  return (
    <div className="screen screen--review">
      <header className="screen__head">
        <h1 className="screen__title">{copy.reviewTitle}</h1>
        <p className="screen__hint">{copy.reviewHint}</p>
        <p className="chip chip--inline" role="status">
          <span aria-hidden="true">{engineChip(state.engine, copy).icon}</span>{" "}
          {engineChip(state.engine, copy).label}
        </p>
        <div className="review__form-callout">
          <button
            type="button"
            className="pill pill--solid review__form-open"
            onClick={() => setManualOpen(true)}
          >
            <span aria-hidden="true">▦</span> {copy.manualFormOpen}
          </button>
          <span className="review__form-short">{copy.manualFormShort}</span>
        </div>
      </header>

      {offlineLite ? (
        <p className="offlinelite" role="status">
          {offlineLiteNotice(state.lang)}
        </p>
      ) : null}

      <LocationCheck
        location={state.localLocation}
        lang={state.lang as Lang}
        onChange={onSetLocation}
      />

      {priorLine ? (
        <PriorVisitLine
          line={priorLine}
          lang={state.lang as Lang}
          label={
            state.lang === "en"
              ? "Last visit"
              : state.lang === "hi"
                ? "पिछली विज़िट"
                : "Pichli visit"
          }
          speakLabel={
            state.lang === "en" ? "Speak" : state.lang === "hi" ? "सुनें" : "Suno"
          }
        />
      ) : null}

      {state.trendNotices.length > 0 ? (
        <section className="trends" aria-label={copy.trendLabel}>
          <p className="trends__title">{copy.trendLabel}</p>
          <ul className="trends__list">
            {state.trendNotices.map((notice) => (
              <li key={`${notice.field}-${notice.reason_code}`} className="trends__item">
                {state.lang === "en" ? notice.message_en : notice.message_hinglish}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <IssueChips
        conditions={state.conditionsActive}
        issues={state.openIssues}
        lang={state.lang as Lang}
        copy={copy}
        onResolveCondition={onResolveCondition}
        onRestoreCondition={onRestoreCondition}
        onResolveIssue={onResolveIssue}
        onRestoreIssue={onRestoreIssue}
        onSnoozeIssue={onSnoozeIssue}
      />

      {state.fields.length === 0 ? (
        <>
          <p className="alert" role="alert">
            {copy.nothingFound}
          </p>

          <label className="row__label" htmlFor="heard">
            {copy.transcriptLabel}
          </label>
          <textarea
            id="heard"
            className="typing__input typing__input--area"
            value={transcript}
            onChange={(event) => setTranscript(event.target.value)}
            rows={3}
          />
          {retryError ? (
            <p className="alert alert--quiet" role="alert">
              {copy.nothingFoundSpoken}
            </p>
          ) : null}
        </>
      ) : null}

      {nameCheck && !nameCheck.agree && nameCheck.browser_name && nameCheck.whisper_name ? (
        <section
          className="namecheck glass"
          aria-labelledby="namecheck-title"
          aria-live="polite"
        >
          <h2 className="namecheck__title" id="namecheck-title">
            {nameWords.title}
          </h2>
          <p className="namecheck__hint">{nameWords.hint}</p>
          <p className="namecheck__heard">
            {nameWords.browser}: <strong>{nameCheck.browser_name}</strong>
          </p>
          <p className="namecheck__heard">
            {nameWords.whisper}: <strong>{nameCheck.whisper_name}</strong>
          </p>
          <p className="namecheck__ask">{nameWords.ask}</p>
          <div className="namecheck__actions">
            <button
              type="button"
              className="pill pill--solid pill--tight"
              onClick={() => onPickName?.(nameCheck.browser_name as string)}
            >
              {nameCheck.browser_name}
            </button>
            <button
              type="button"
              className="pill pill--solid pill--tight"
              onClick={() => onPickName?.(nameCheck.whisper_name as string)}
            >
              {nameCheck.whisper_name}
            </button>
            <button
              type="button"
              className="linkbtn"
              onClick={() => onDismissNameCheck?.()}
            >
              {nameWords.keep}
            </button>
          </div>
        </section>
      ) : null}

      <ul className="fields">
        {state.fields.map((entry) => {
          const name = entry.field.name;
          const isEditing = editing === name;
          return (
            <li key={name} className="fieldcard glass">
              <div className="fieldcard__top">
                <span className="fieldcard__label">
                  {fieldLabel(entry.field, state.lang as Lang)}
                </span>
                <StatusBadge status={entry.status} lang={state.lang} />
              </div>
              {entry.field.decided_by && entry.field.decided_by !== "rules" ? (
                <p className="chip chip--inline" role="note">
                  {entry.field.decided_by === "llm"
                    ? copy.sourceLlm
                    : copy.sourceGliner}
                </p>
              ) : null}

              {isEditing ? (
                <form className="typing" onSubmit={(event) => saveEdit(event, name)}>
                  <div className="typing__row">
                    <input
                      className="typing__input"
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      aria-label={`${copy.editField} ${fieldLabel(entry.field, state.lang as Lang)}`}
                      autoFocus
                    />
                    <button type="submit" className="pill pill--solid pill--tight">
                      {copy.saveEdit}
                    </button>
                    <button
                      type="button"
                      className="pill pill--outline pill--tight"
                      onClick={() => setEditing(null)}
                    >
                      {copy.cancel}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="fieldcard__row">
                  <p className="fieldcard__value">{entry.display}</p>
                  <button
                    type="button"
                    className="linkbtn"
                    onClick={() => startEdit(name, entry.display)}
                  >
                    {copy.editField}
                  </button>
                </div>
              )}

              <div className="confidence">
                <span className="confidence__label">
                  {copy.confidence} {Math.round(entry.field.confidence * 100)}%
                </span>
                <span
                  className="confidence__bar"
                  role="img"
                  aria-label={`${copy.confidence} ${Math.round(entry.field.confidence * 100)}%`}
                >
                  <span
                    className={`confidence__fill confidence__fill--${entry.status}`}
                    style={{ width: `${Math.round(entry.field.confidence * 100)}%` }}
                  />
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      <section className="nextvisit" aria-labelledby="nextvisit-title">
        <div className="nextvisit__head">
          <h2 className="nextvisit__title" id="nextvisit-title">
            {copy.nextSurveyLabel}
          </h2>
          <p className="screen__hint">{copy.nextSurveyHint}</p>
        </div>
        <form className="nextvisit__row" onSubmit={saveNext} noValidate>
          <input
            type="date"
            className="typing__input nextvisit__input"
            min={isoToday()}
            value={nextValue}
            aria-label={copy.nextSurveyLabel}
            onChange={(event) => {
              setNextDraft(event.target.value);
              setNextDirty(true);
              setNextInvalid(false);
            }}
          />
          <button type="submit" className="pill pill--solid pill--tight">
            {copy.nextSurveySave}
          </button>
          <button
            type="button"
            className="pill pill--outline pill--tight"
            onClick={clearNext}
            disabled={!nextValue}
          >
            {copy.nextSurveyClear}
          </button>
        </form>
        {nextValue ? null : <p className="screen__hint">{copy.nextSurveyNone}</p>}
        {nextInvalid ? (
          <p className="alert alert--quiet" role="alert">
            {copy.nextSurveyInvalid}
          </p>
        ) : null}
      </section>

      {state.plan.length > 0 ? (
        <p className="screen__hint">
          {copy.needsCheck}: {state.plan.length}
        </p>
      ) : null}

      <div className="screen__actions">
        {state.fields.length === 0 ? (
          <button type="button" className="pill pill--solid" onClick={retry}>
            {copy.fixTranscript}
          </button>
        ) : (
          <button type="button" className="pill pill--solid" onClick={onContinue}>
            {copy.continueLabel}
          </button>
        )}
        <button type="button" className="pill pill--outline" onClick={onCancel}>
          {copy.cancel}
        </button>
      </div>
    </div>
  );
}
