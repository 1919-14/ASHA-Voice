import { useState } from "react";

import type { Lang } from "../api/types";
import { AUDIO_QUEUE_ENABLED, type AudioClip } from "../lib/audioQueue";
import type { Copy } from "../i18n";
import CloudSpeech from "./CloudSpeech";

export interface AudioQueueProps {
  copy: Copy;
  lang: Lang;
  clips: AudioClip[];
  hasKey: boolean;
  busy?: boolean;
  error?: boolean;
  onSave: (blob: Blob, durationMs: number | null) => void;
  onTranscribe: (clip: AudioClip) => void;
  onDelete: (clip: AudioClip) => void;
}

function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AudioQueue({
  copy,
  lang,
  clips,
  hasKey,
  busy = false,
  error = false,
  onSave,
  onTranscribe,
  onDelete,
}: AudioQueueProps) {
  const [consent, setConsent] = useState(false);
  if (!AUDIO_QUEUE_ENABLED) return null;

  return (
    <section className="audioqueue card" aria-labelledby="audioqueue-title">
      <h2 className="audioqueue__title" id="audioqueue-title">
        {copy.audioQueueTitle}
      </h2>
      <p className="audioqueue__hint">{copy.audioQueueHint}</p>

      <CloudSpeech
        copy={copy}
        disabled={busy}
        onAudio={(blob, durationMs) => onSave(blob, durationMs ?? null)}
      />

      <p className="audioqueue__privacy" role="note">
        {copy.audioQueueLocalOnly}
      </p>

      {clips.length === 0 ? (
        <p className="screen__hint">{copy.audioQueueEmpty}</p>
      ) : (
        <ul className="audioqueue__list">
          {clips.map((clip) => (
            <li className="audioclip" key={clip.id}>
              <div className="audioclip__top">
                <span className="audioclip__label">{copy.audioQueueStored}</span>
                <span className="audioclip__meta">
                  {when(clip.created_at)}
                  {clip.duration_ms !== null ? ` · ${Math.ceil(clip.duration_ms / 1000)}s` : ""}
                  {clip.size_bytes > 0 ? ` · ${Math.ceil(clip.size_bytes / 1024)} KB` : ""}
                </span>
              </div>
              <p className="audioclip__retention">{copy.audioQueueDeleteHint}</p>
              <div className="audioclip__actions">
                {hasKey ? (
                  <button
                    type="button"
                    className="pill pill--solid pill--tight"
                    disabled={!consent || busy}
                    onClick={() => onTranscribe(clip)}
                  >
                    {busy ? copy.audioQueueBusy : copy.audioQueueTranscribe}
                  </button>
                ) : (
                  <span className="audioclip__manual">{copy.audioQueueNoKey}</span>
                )}
                <button
                  type="button"
                  className="pill pill--outline pill--tight"
                  disabled={busy}
                  onClick={() => onDelete(clip)}
                >
                  {copy.audioQueueDelete}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {hasKey ? (
        <label className="audioqueue__consent">
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
          />
          <span>{copy.audioQueueConsent}</span>
        </label>
      ) : (
        <p className="audioqueue__manual" role="note">
          {copy.audioQueueNoKey}
        </p>
      )}

      {error ? (
        <p className="alert alert--quiet" role="alert">
          {copy.audioQueueFailed}
        </p>
      ) : null}

      {/* The language is part of the stored clip; it is never sent with a delete. */}
      <span className="sr-only" data-clip-lang={lang} />
    </section>
  );
}
