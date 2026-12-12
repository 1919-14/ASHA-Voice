import { type FormEvent, type ReactNode, useState } from "react";

import type { Capabilities, Lang, NoiseLevel } from "../api/types";
import type { Copy } from "../i18n";
import type { VisitState } from "../state/visitMachine";
import { SAMPLES } from "../samples";
import AudioQueue from "../components/AudioQueue";
import CloudSpeech from "../components/CloudSpeech";
import MicIcon from "../components/MicIcon";
import ScriptGuide from "../components/ScriptGuide";
import { AUDIO_QUEUE_ENABLED, type AudioClip } from "../lib/audioQueue";
import type { CheckTodayItem } from "../lib/checkToday";

export type HealthState = "checking" | "connected" | "unreachable";

export interface HomeProps {
  state: VisitState;
  copy: Copy;
  health: HealthState;
  online: boolean;
  micSupported: boolean;
  onStart: () => void;
  onSample: (transcript: string) => void;
  onSubmitText: (text: string) => void;
  onLang: (lang: Lang) => void;
  onNoise: (noise: NoiseLevel) => void;
  capabilities?: Capabilities | null;
  cloudBusy?: boolean;
  cloudError?: boolean;
  onCloudAudio?: (blob: Blob) => void;
  audioClips?: AudioClip[];
  audioBusy?: boolean;
  audioError?: boolean;
  onSaveAudioClip?: (blob: Blob, durationMs: number | null) => void;
  onTranscribeAudioClip?: (clip: AudioClip) => void;
  onDeleteAudioClip?: (clip: AudioClip) => void;
  /** WF-C2: at most two local checks; the card is hidden when empty. */
  checkToday?: CheckTodayItem[];
  onCheckToday?: (item: CheckTodayItem) => void;
  debug?: ReactNode;
}

/** The worker's choice to keep the check card folded, remembered per device. */
const CHECK_CARD_KEY = "asha.checkToday.open";

function readCheckCardOpen(): boolean {
  try {
    return window.localStorage.getItem(CHECK_CARD_KEY) !== "0";
  } catch {
    // Private mode: the card is simply unfolded again next time.
    return true;
  }
}

function saveCheckCardOpen(open: boolean): void {
  try {
    window.localStorage.setItem(CHECK_CARD_KEY, open ? "1" : "0");
  } catch {
    // Nothing to remember; the card still works for this visit.
  }
}

export default function Home({
  state,
  copy,
  health,
  online,
  micSupported,
  onStart,
  onSample,
  onSubmitText,
  onLang,
  onNoise,
  capabilities,
  cloudBusy = false,
  cloudError = false,
  onCloudAudio,
  audioClips = [],
  audioBusy = false,
  audioError = false,
  onSaveAudioClip,
  onTranscribeAudioClip,
  onDeleteAudioClip,
  checkToday = [],
  onCheckToday,
  debug,
}: HomeProps) {
  const [typed, setTyped] = useState("");
  const [cloudOn, setCloudOn] = useState(false);
  const [checksOpen, setChecksOpen] = useState<boolean>(() => readCheckCardOpen());

  const setChecksVisible = (open: boolean) => {
    setChecksOpen(open);
    saveCheckCardOpen(open);
  };

  const submitTyped = (event: FormEvent) => {
    event.preventDefault();
    const text = typed.trim();
    if (!text) return;
    onSubmitText(text);
    setTyped("");
  };

  const serverDown = health === "unreachable";

  return (
    <div className="screen screen--home">
      <section className="hero card">
        <p className="banner">{copy.banner}</p>

        <h1 className="hero__title" lang={state.lang === "hi" ? "hi" : undefined}>
          {copy.headline}
        </h1>
        <p className="hero__tagline">{copy.subheadline}</p>

        <div className="mic-well">
          <button
            type="button"
            className="mic"
            onClick={onStart}
            disabled={!micSupported}
            aria-describedby="mic-hint"
          >
            <MicIcon />
            <span className="mic__label">{copy.mic}</span>
          </button>
        </div>
      </section>

      <ScriptGuide copy={copy} lang={state.lang} onTry={() => onSample(copy.scriptExample)} />

      {checkToday.length === 0 ? null : checksOpen ? (
        <section className="check-today card" aria-label={copy.checkTodayTitle}>
          <div className="check-today__head">
            <h2 className="check-today__title">{copy.checkTodayTitle}</h2>
            <span className="check-today__hint">{copy.checkTodayHint}</span>
            <button
              type="button"
              className="check-today__min"
              aria-expanded="true"
              aria-label={copy.checkTodayHide}
              title={copy.checkTodayHide}
              onClick={() => setChecksVisible(false)}
            >
              <span aria-hidden="true">−</span>
            </button>
          </div>
          <ul className="check-today__list">
            {checkToday.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="check-today__item"
                  onClick={() => onCheckToday?.(item)}
                >
                  <span className="check-today__text">{item.text}</span>
                  <span className="check-today__action">{item.action} →</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <button
          type="button"
          className="check-today__tab"
          aria-expanded="false"
          onClick={() => setChecksVisible(true)}
        >
          <span className="check-today__tab-dot" aria-hidden="true" />
          <span>
            {copy.checkTodayTitle} · {checkToday.length}
          </span>
          <span className="check-today__tab-open" aria-hidden="true">
            ⌃
          </span>
        </button>
      )}

      <section className="home__panel card">
        {!micSupported ? (
          <p className="alert" role="alert">
            {copy.micUnsupported}
          </p>
        ) : null}

        {serverDown ? (
          <p className="alert" role="alert">
            {copy.serverDown}
          </p>
        ) : null}

        {state.error && state.error.reason !== "no-speech" ? (
          <p className="alert" role="alert">
            {state.error.message}
          </p>
        ) : null}

        {AUDIO_QUEUE_ENABLED &&
        (!micSupported || Boolean(state.error)) &&
        onSaveAudioClip &&
        onTranscribeAudioClip &&
        onDeleteAudioClip ? (
          <AudioQueue
            copy={copy}
            lang={state.lang}
            clips={audioClips}
            hasKey={Boolean(capabilities?.stt)}
            busy={audioBusy}
            error={audioError}
            onSave={onSaveAudioClip}
            onTranscribe={onTranscribeAudioClip}
            onDelete={onDeleteAudioClip}
          />
        ) : null}

        <div className="row">
          <span className="row__label" id="lang-label">
            {copy.language}
          </span>
          <div className="segmented" role="group" aria-labelledby="lang-label">
            {(
              [
                ["hinglish", copy.langHinglish],
                ["hi", copy.langHindi],
                ["en", copy.langEnglish],
              ] as [Lang, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className="pill pill--outline pill--tight"
                aria-pressed={state.lang === value}
                onClick={() => onLang(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="row">
          <span className="row__label" id="noise-label">
            {copy.noise}
          </span>
          <div className="segmented" role="group" aria-labelledby="noise-label">
            {(
              [
                ["low", copy.quiet],
                ["high", copy.noisy],
              ] as [NoiseLevel, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className="pill pill--outline pill--tight"
                aria-pressed={state.noise === value}
                onClick={() => onNoise(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {capabilities?.stt && onCloudAudio ? (
          <div className="samples">
            <span className="row__label">{copy.cloudSpeech}</span>
            <button
              type="button"
              className="pill pill--outline pill--tight"
              aria-pressed={cloudOn}
              onClick={() => setCloudOn((value) => !value)}
            >
              {cloudOn ? "✓" : "○"} {copy.cloudSpeech}
            </button>
            {cloudOn ? (
              <>
                <p className="trust">{copy.privacyCloud}</p>
                <CloudSpeech copy={copy} disabled={cloudBusy} onAudio={onCloudAudio} />
                {cloudError ? (
                  <p className="alert alert--quiet" role="alert">
                    {copy.cloudFailed}
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}

        <div className="samples">
          <span className="row__label">{copy.samples}</span>
          <div className="samples__list">
            {SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className="pill pill--outline pill--tight"
                onClick={() => onSample(sample.transcript)}
              >
                {state.lang === "hi" ? sample.labelHi : state.lang === "en" ? sample.labelEn : sample.label}
              </button>
            ))}
          </div>
        </div>

        <form className="typing" onSubmit={submitTyped}>
          <label className="row__label" htmlFor="typed">
            {copy.typeInstead}
          </label>
          <div className="typing__row">
            <input
              id="typed"
              className="typing__input"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder={copy.typePlaceholder}
              autoComplete="off"
            />
            <button type="submit" className="pill pill--outline pill--tight" disabled={!typed.trim()}>
              {copy.send}
            </button>
          </div>
        </form>

        <div className="home__status">
          <p className="chip" role="status" aria-live="polite">
            {online ? copy.online : copy.offline} ·{" "}
            {health === "connected" ? "API" : health === "checking" ? "…" : copy.noApi}
          </p>

          <p className="chip" role="status">
            {capabilities?.llm ? copy.engineAi : copy.aiAssistOff}
          </p>

          <p className="trust">{copy.trust}</p>
        </div>

        <p id="mic-hint" className="sr-only">
          {copy.listeningHint}
        </p>

        {debug}
      </section>
    </div>
  );
}
