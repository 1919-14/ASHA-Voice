import type { Copy } from "../i18n";
import { currentField, currentReadback, type VisitState } from "../state/visitMachine";
import MicIcon from "../components/MicIcon";

export interface VerifyProps {
  state: VisitState;
  copy: Copy;
  micSupported: boolean;
  onSpeakAgain: () => void;
  onYes: () => void;
  onNo: () => void;
  onAnswerVoice: () => void;
  onKeypad: () => void;
  onCancel: () => void;
}

export default function Verify({
  state,
  copy,
  micSupported,
  onSpeakAgain,
  onYes,
  onNo,
  onAnswerVoice,
  onKeypad,
  onCancel,
}: VerifyProps) {
  const readback = currentReadback(state);
  const field = currentField(state);
  const question = readback
    ? state.lang === "en"
      ? readback.prompt_en
      : readback.prompt_hinglish
    : "";

  return (
    <div className="screen screen--verify">
      <p className="screen__kicker">{copy.questionLabel}</p>

      <h1 className="verify__question" aria-live="polite" lang={state.lang === "hi" ? "hi" : undefined}>
        {question}
      </h1>

      {field ? <p className="verify__current">{field.display}</p> : null}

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

      <div className="verify__tools">
        <button type="button" className="pill pill--outline" onClick={onSpeakAgain}>
          {copy.hearAgain}
        </button>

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

      <button type="button" className="linkbtn" onClick={onCancel}>
        {copy.cancel}
      </button>
    </div>
  );
}
