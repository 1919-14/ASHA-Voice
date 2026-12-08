import type { FailedNote } from "../lib/db";

export interface FailedTrayProps {
  notes: FailedNote[];
  onRetry: (note: FailedNote) => void;
  onDelete: (note: FailedNote) => void;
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

export default function FailedTray({ notes, onRetry, onDelete }: FailedTrayProps) {
  if (notes.length === 0) return null;

  return (
    <section className="failedtray" aria-labelledby="failedtray-title">
      <div className="failedtray__head">
        <h2 className="metrics__group" id="failedtray-title">
          Notes needing review
        </h2>
        <p className="screen__hint">
          Extraction failed, so the exact note is kept on this phone. It was not sent to
          the server.
        </p>
      </div>
      <ul className="failedtray__list">
        {notes.map((note) => (
          <li className="failednote" key={note.id}>
            <div className="failednote__top">
              <span className="failednote__state">Needs review</span>
              <span className="failednote__meta">
                {when(note.created_at)} · {note.lang} · try {note.attempts}
              </span>
            </div>
            <p className="failednote__raw">{note.transcript}</p>
            <div className="failednote__actions">
              <button type="button" className="pill pill--solid pill--tight" onClick={() => onRetry(note)}>
                Retry extraction
              </button>
              <button type="button" className="pill pill--outline pill--tight" onClick={() => onDelete(note)}>
                Delete note
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
