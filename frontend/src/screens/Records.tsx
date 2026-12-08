import { useEffect, useState } from "react";

import type { OpenIssue, RecordField, VisitRecord } from "../api/types";
import FailedTray from "../components/FailedTray";
import IssueChips from "../components/IssueChips";
import { fieldLabel, type Copy } from "../i18n";
import type { Lang } from "../api/types";
import { parseCorrection } from "../lib/corrections";
import type { FailedNote } from "../lib/db";
import { accuracyLabel, mapsUrl } from "../lib/location";

export interface RecordsProps {
  records: VisitRecord[];
  copy: Copy;
  syncState: "idle" | "syncing" | "ok" | "failed";
  onSyncNow: () => void;
  onRefresh: () => void;
  /** WF-C2: open one record directly when Home follows up a saved visit. */
  initialOpenId?: string | null;
  failedNotes?: FailedNote[];
  onRetryFailed?: (note: FailedNote) => void;
  onDeleteFailed?: (note: FailedNote) => void;
  onEdit: (
    record: VisitRecord,
    patch: {
      fields: RecordField[];
      summary: string;
      corrections: number;
      conditions_active?: string[];
      open_issues?: OpenIssue[];
    },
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
  initialOpenId = null,
  failedNotes = [],
  onRetryFailed = () => undefined,
  onDeleteFailed = () => undefined,
  onEdit,
}: RecordsProps) {
  const pending = records.filter((record) => record.pending).length;
  const [open, setOpen] = useState<string | null>(initialOpenId);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState("");

  useEffect(() => {
    setOpen(initialOpenId);
  }, [initialOpenId]);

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

  /** A cure/snooze changes the stored lists, not the measured fields. */
  const saveLists = (
    record: VisitRecord,
    patch: { conditions_active?: string[]; open_issues?: OpenIssue[] },
  ) => {
    onEdit(record, {
      fields: record.fields,
      summary: record.summary ?? "",
      corrections: record.corrections,
      ...patch,
    });
  };

  return (
    <div className="screen screen--records">
      <header className="screen__head">
        <h1 className="screen__title">{copy.recordsTitle}</h1>
        <p className="screen__hint">
          {records.length} {copy.recordsCount} · {pending} {copy.pendingLabel}
        </p>
      </header>

      <FailedTray notes={failedNotes} onRetry={onRetryFailed} onDelete={onDeleteFailed} />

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

                <IssueChips
                  conditions={record.conditions_active ?? []}
                  issues={record.open_issues ?? []}
                  lang={record.lang as Lang}
                  copy={copy}
                  onResolveCondition={(code) =>
                    saveLists(record, {
                      conditions_active: (record.conditions_active ?? []).filter(
                        (entry) => entry !== code,
                      ),
                    })
                  }
                  onRestoreCondition={(code) => {
                    const current = record.conditions_active ?? [];
                    if (!current.includes(code)) {
                      saveLists(record, {
                        conditions_active: [...current, code].sort(),
                      });
                    }
                  }}
                  onResolveIssue={(issue) =>
                    saveLists(record, {
                      open_issues: (record.open_issues ?? []).filter(
                        (entry) => entry.code !== issue.code,
                      ),
                    })
                  }
                  onRestoreIssue={(issue) => {
                    const current = record.open_issues ?? [];
                    if (!current.some((entry) => entry.code === issue.code)) {
                      saveLists(record, { open_issues: [...current, issue] });
                    }
                  }}
                  onSnoozeIssue={(issue) =>
                    saveLists(record, {
                      open_issues: (record.open_issues ?? []).map((entry) =>
                        entry.code === issue.code
                          ? { ...entry, status: "snoozed" as const }
                          : entry,
                      ),
                    })
                  }
                />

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

                    {record.local_location ? (
                      <p className="record__map">
                        <a
                          href={mapsUrl(record.local_location)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {record.lang === "en"
                            ? "Open phone location in Google Maps"
                            : record.lang === "hi"
                              ? "फ़ोन का लोकेशन Google Maps में खोलें"
                              : "Phone location Google Maps mein kholein"}{" "}
                          ↗
                        </a>{" "}
                        <span className="record__map-note">
                          {accuracyLabel(record.local_location)} ·{" "}
                          {record.lang === "hi"
                            ? "कैप्चर के समय फ़ोन की जगह"
                            : record.lang === "en"
                              ? "phone position at capture"
                              : "capture ke waqt phone ki jagah"}
                        </span>
                      </p>
                    ) : null}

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
