import { useState, type FormEvent } from "react";

import type { Lang, OpenIssue } from "../api/types";
import StatusBadge from "../components/StatusBadge";
import IssueChips from "../components/IssueChips";
import { fieldLabel, type Copy } from "../i18n";
import { parseCorrection } from "../lib/corrections";
import type { VisitState } from "../state/visitMachine";

export interface ReviewProps {
  state: VisitState;
  copy: Copy;
  onContinue: () => void;
  onCancel: () => void;
  /** Persist one corrected value. The keypad and the voice answer use it too. */
  onSaveField: (name: string, value: unknown, display: string) => void;
  /** Re-run extraction on an edited transcript when nothing was found. */
  onRetry: (transcript: string) => void;
  onResolveCondition: (code: string) => void;
  onRestoreCondition: (code: string) => void;
  onResolveIssue: (issue: OpenIssue) => void;
  onRestoreIssue: (issue: OpenIssue) => void;
  onSnoozeIssue: (issue: OpenIssue) => void;
}

export default function Review({
  state,
  copy,
  onContinue,
  onCancel,
  onSaveField,
  onRetry,
  onResolveCondition,
  onRestoreCondition,
  onResolveIssue,
  onRestoreIssue,
  onSnoozeIssue,
}: ReviewProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [transcript, setTranscript] = useState(state.transcript);
  const [retryError, setRetryError] = useState(false);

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

  return (
    <div className="screen screen--review">
      <header className="screen__head">
        <h1 className="screen__title">{copy.reviewTitle}</h1>
        <p className="screen__hint">{copy.reviewHint}</p>
        <p className="chip chip--inline" role="status">
          <span aria-hidden="true">{state.engine === "rules+llm" ? "✦" : "✓"}</span>{" "}
          {state.engine === "rules+llm" ? copy.engineAi : copy.engineRules}
        </p>
      </header>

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
