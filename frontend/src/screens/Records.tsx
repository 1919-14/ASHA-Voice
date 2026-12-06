import { useState } from "react";

import type { RecordField, VisitRecord } from "../api/types";
import { fieldLabel, type Copy } from "../i18n";
import type { Lang } from "../api/types";
import { parseCorrection } from "../lib/corrections";

export interface RecordsProps {
  records: VisitRecord[];
  copy: Copy;
  syncState: "idle" | "syncing" | "ok" | "failed";
  onSyncNow: () => void;
  onRefresh: () => void;
  onEdit: (
    record: VisitRecord,
    patch: { fields: RecordField[]; summary: string; corrections: number },
  ) => void;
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

export default function Records({
  records,
  copy,
  syncState,
  onSyncNow,
  onRefresh,
  onEdit,
}: RecordsProps) {
  const pending = records.filter((record) => record.pending).length;
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState("");

  const startEdit = (record: VisitRecord) => {
    const values: Record<string, string> = {};
    for (const field of record.fields) values[field.name] = field.display;
    setDraft(values);
    setSummary(record.summary ?? "");
    setEditing(record.id);
    setOpen(record.id);
  };

  const save = (record: VisitRecord) => {
    const fields: RecordField[] = record.fields.map((field) => {
      const parsed = parseCorrection(field.name, draft[field.name] ?? field.display);
      if (!parsed) return field;
      return {
        ...field,
        value: parsed.value,
        display: parsed.display,
        status: "green",
        corrected: true,
      };
    });
    onEdit(record, {
      fields,
      summary,
      corrections: record.corrections + 1,
    });
    setEditing(null);
  };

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
          {records.map((record) => {
            const expanded = open === record.id;
            const isEditing = editing === record.id;
            return (
              <li key={record.id} className="recordrow">
                <div className="recordrow__top">
                  <span className="recordrow__name">{nameOf(record)}</span>
                  <span
                    className={`recordrow__state recordrow__state--${record.pending ? "pending" : "synced"}`}
                  >
                    {record.pending ? copy.pendingLabel : copy.syncedLabel}
                  </span>
                </div>
                <p className="recordrow__meta">
                  {when(record.saved_at)} · {record.fields.length} {copy.fieldsLabel} ·{" "}
                  {record.readbacks} {copy.readbackLabel} · {record.corrections}{" "}
                  {copy.correctedLabel}
                </p>

                {record.summary ? (
                  <p className="record__summary">
                    <strong>{copy.summaryLabel}:</strong> {record.summary}
                  </p>
                ) : null}

                <div className="recordrow__actions">
                  <button
                    type="button"
                    className="linkbtn"
                    aria-expanded={expanded}
                    onClick={() => setOpen(expanded ? null : record.id)}
                  >
                    {expanded ? copy.collapseRecord : copy.expandRecord}
                  </button>
                  <button type="button" className="linkbtn" onClick={() => startEdit(record)}>
                    {copy.editRecord}
                  </button>
                </div>

                {expanded ? (
                  <div className="record__details">
                    <p className="screen__hint">
                      <strong>{copy.transcriptLabel}:</strong> {record.transcript || "—"}
                    </p>

                    {isEditing ? (
                      <>
                        <p className="screen__hint">{copy.recordEditHint}</p>
                        {record.fields.map((field) => (
                          <label key={field.name} className="record__field">
                            <span>{fieldLabel(field, record.lang as Lang)}</span>
                            <input
                              className="typing__input"
                              value={draft[field.name] ?? field.display}
                              onChange={(event) =>
                                setDraft((current) => ({
                                  ...current,
                                  [field.name]: event.target.value,
                                }))
                              }
                            />
                          </label>
                        ))}
                        <label className="record__field">
                          <span>{copy.summaryLabel}</span>
                          <textarea
                            className="typing__input typing__input--area"
                            rows={2}
                            value={summary}
                            onChange={(event) => setSummary(event.target.value)}
                          />
                        </label>
                        <div className="screen__actions">
                          <button
                            type="button"
                            className="pill pill--solid"
                            onClick={() => save(record)}
                          >
                            {copy.saveEdit}
                          </button>
                          <button
                            type="button"
                            className="pill pill--outline"
                            onClick={() => setEditing(null)}
                          >
                            {copy.cancel}
                          </button>
                        </div>
                      </>
                    ) : (
                      <ul className="record__values">
                        {record.fields.map((field) => (
                          <li key={field.name}>
                            <span>{fieldLabel(field, record.lang as Lang)}</span>
                            <span>{field.display}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : null}

                {record.sync_error ? (
                  <p className="recordrow__error">{record.sync_error}</p>
                ) : null}
              </li>
            );
          })}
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
