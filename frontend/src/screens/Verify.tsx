import { useState, type FormEvent } from "react";

import type { Copy } from "../i18n";
import { parseCorrection } from "../lib/corrections";
import { currentField, currentReadback, type VisitState } from "../state/visitMachine";
import MicIcon from "../components/MicIcon";

export interface VerifyProps {
  state: VisitState;
  copy: Copy;
  micSupported: boolean;
  /** Kyun? speaks the reason; without a voice the sentence is already on screen. */
  voiceAvailable: boolean;
  onSpeakAgain: () => void;
  onWhy: () => void;
  onYes: () => void;
  onNo: () => void;
  onAnswerVoice: () => void;
  voiceError: boolean;
  onKeypad: () => void;
  onCorrect: (value: unknown, display: string) => void;
  onCancel: () => void;
}

export default function Verify({
  state,
  copy,
  micSupported,
  voiceAvailable,
  onSpeakAgain,
  onWhy,
  onYes,
  onNo,
  onAnswerVoice,
  voiceError,
  onKeypad,
  onCorrect,
  onCancel,
}: VerifyProps) {
  const readback = currentReadback(state);
  const field = currentField(state);
  const [typed, setTyped] = useState("");
  const [invalid, setInvalid] = useState(false);

  const question = readback
    ? state.lang === "en"
      ? readback.prompt_en
      : readback.prompt_hinglish
    : "";

  // PROD-1: the reason is always readable, but only spoken when asked. Reading it
  // out automatically would turn one question into two.
  const why = readback
    ? state.lang === "en"
      ? (readback.why_en ?? "")
      : (readback.why_hinglish ?? "")
    : "";

  const submitTyped = (event: FormEvent) => {
    event.preventDefault();
    // A read-back can ask for a field the extractor never produced, such as a
    // missing name or BP. The typed answer is the only way to supply it, so the
    // parse target comes from the plan when the field list has nothing to match.
    const target = field?.field.name ?? readback?.field;
    if (!target) return;
    // Typing is the universal correction path: a name has no keypad.
    const parsed = parseCorrection(target, typed);
    if (!parsed) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setTyped("");
    onCorrect(parsed.value, parsed.display);
  };

  return (
    <div className="screen screen--verify">
      <p className="screen__kicker">{copy.questionLabel}</p>

      <h1 className="verify__question" aria-live="polite" lang={state.lang === "hi" ? "hi" : undefined}>
        {question}
      </h1>

      {field ? <p className="verify__current">{field.display}</p> : null}

      {why ? <p className="verify__why">{why}</p> : null}

      {state.mode === "ask-correct" ? (
        <p className="alert alert--quiet" role="alert">
          {copy.askCorrect}
        </p>
      ) : null}

      <div className="verify__actions">
        <button type="button" className="pill pill--solid pill--giant" onClick={onYes}>
          {copy.yes}
        </button>
        <button type="button" className="pill pill--outline pill--giant" onClick={onNo}>
          {copy.no}
        </button>
      </div>

      <form className="typing" onSubmit={submitTyped}>
        <label className="row__label" htmlFor="correction">
          {copy.editField}
        </label>
        <div className="typing__row">
          <input
            id="correction"
            className="typing__input"
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              setInvalid(false);
            }}
            placeholder={copy.typePlaceholder}
            autoComplete="off"
          />
          <button type="submit" className="pill pill--solid pill--tight" disabled={!typed.trim()}>
            {copy.saveEdit}
          </button>
        </div>
      </form>

      {invalid ? (
        <p className="alert alert--quiet" role="alert">
          {copy.askCorrect}
        </p>
      ) : null}

      <div className="verify__tools">
        <button type="button" className="pill pill--outline" onClick={onSpeakAgain}>
          {copy.hearAgain}
        </button>

        {why ? (
          <button
            type="button"
            className="pill pill--outline"
            onClick={onWhy}
            disabled={!voiceAvailable}
          >
            {copy.whyLabel}
          </button>
        ) : null}

        <button
          type="button"
          className="pill pill--outline"
          onClick={onAnswerVoice}
          disabled={!micSupported}
        >
          <MicIcon size={20} />
          {copy.answerByVoice}
        </button>

        <button type="button" className="pill pill--outline" onClick={onKeypad}>
          {copy.keypadTitle}
        </button>
      </div>

      {voiceError ? (
        <p className="alert alert--quiet" role="alert">
          {copy.answerVoiceFailed}
        </p>
      ) : null}

      <button type="button" className="linkbtn" onClick={onCancel}>
        {copy.cancel}
      </button>
    </div>
  );
}
