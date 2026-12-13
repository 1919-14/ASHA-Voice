import type { Copy } from "../i18n";
import MicIcon from "../components/MicIcon";
import MicWave from "../components/MicWave";

export interface ListeningProps {
  copy: Copy;
  /** Final phrases captured so far, joined for display. */
  heard: string;
  interim: string;
  onDone: () => void;
  onCancel: () => void;
}

export default function Listening({ copy, heard, interim, onDone, onCancel }: ListeningProps) {
  const shown = [heard, interim.trim()].filter(Boolean).join(" ");

  return (
    <div className="screen screen--listening">
      <div className="listening">
        <div className="ring" aria-hidden="true">
          <span className="ring__inner">
            <MicIcon />
          </span>
        </div>

        <MicWave />

        <h1 className="listening__title">{copy.listening}</h1>

        {shown ? (
          <p className="listening__heard" aria-live="polite">
            <span className="listening__label">{copy.listeningHeardLabel}</span>
            {shown}
          </p>
        ) : (
          <p className="listening__live" aria-live="polite">
            {copy.listeningHint}
          </p>
        )}

        <p className="listening__more">{copy.listeningMore}</p>

        <div className="screen__actions listening__actions">
          <button type="button" className="pill pill--solid" onClick={onDone}>
            {copy.finishSpeaking}
          </button>
          <button type="button" className="pill pill--outline" onClick={onCancel}>
            {copy.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}
