import type { Copy } from "../i18n";
import MicIcon from "../components/MicIcon";

export interface ListeningProps {
  copy: Copy;
  interim: string;
  onCancel: () => void;
}

export default function Listening({ copy, interim, onCancel }: ListeningProps) {
  return (
    <div className="screen screen--listening">
      <div className="listening">
        <div className="ring" aria-hidden="true">
          <span className="ring__inner">
            <MicIcon />
          </span>
        </div>

        <h1 className="listening__title">{copy.listening}</h1>

        <p className="listening__live" aria-live="polite">
          {interim || copy.listeningHint}
        </p>

        <button type="button" className="pill pill--outline" onClick={onCancel}>
          {copy.cancel}
        </button>
      </div>
    </div>
  );
}
