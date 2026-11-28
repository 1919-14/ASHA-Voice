import type { VisitRecord } from "../api/types";
import type { Copy } from "../i18n";

export interface RecordsProps {
  records: VisitRecord[];
  copy: Copy;
  syncState: "idle" | "syncing" | "ok" | "failed";
  onSyncNow: () => void;
  onRefresh: () => void;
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

function nameOf(record: VisitRecord): string {
  const name = record.fields.find((field) => field.name === "name");
  return name?.display || record.visit_kind;
}

export default function Records({ records, copy, syncState, onSyncNow, onRefresh }: RecordsProps) {
  const pending = records.filter((record) => record.pending).length;

  return (
    <div className="screen screen--records">
      <header className="screen__head">
        <h1 className="screen__title">{copy.recordsTitle}</h1>
        <p className="screen__hint">
          {records.length} {copy.recordsCount} · {pending} {copy.pendingLabel}
        </p>
      </header>

      {records.length === 0 ? (
        <p className="screen__hint">{copy.recordsEmpty}</p>
      ) : (
        <ul className="records">
          {records.map((record) => (
            <li key={record.id} className="recordrow">
              <div className="recordrow__top">
                <span className="recordrow__name">{nameOf(record)}</span>
                <span className={`recordrow__state recordrow__state--${record.pending ? "pending" : "synced"}`}>
                  {record.pending ? copy.pendingLabel : copy.syncedLabel}
                </span>
              </div>
              <p className="recordrow__meta">
                {when(record.saved_at)} · {record.fields.length} {copy.fieldsLabel} ·{" "}
                {record.readbacks} {copy.readbackLabel} · {record.corrections} {copy.correctedLabel}
              </p>
              {record.sync_error ? (
                <p className="recordrow__error">{record.sync_error}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <div className="screen__actions">
        <button
          type="button"
          className="pill pill--solid"
          onClick={onSyncNow}
          disabled={syncState === "syncing"}
        >
          {syncState === "syncing" ? copy.syncing : copy.syncNow}
        </button>
        <button type="button" className="pill pill--outline" onClick={onRefresh}>
          {copy.refresh}
        </button>
      </div>
    </div>
  );
}
