import { type FormEvent, type ReactNode, useState } from "react";

import type { Lang, NoiseLevel } from "../api/types";
import type { Copy } from "../i18n";
import type { VisitState } from "../state/visitMachine";
import { SAMPLES } from "../samples";
import MicIcon from "../components/MicIcon";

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
  debug?: ReactNode;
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
  debug,
}: HomeProps) {
  const [typed, setTyped] = useState("");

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
