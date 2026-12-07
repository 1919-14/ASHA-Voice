import { useEffect, useRef, useState } from "react";

import type { Lang, OpenIssue } from "../api/types";
import { conditionLabel, issueLabel, type Copy } from "../i18n";

/** How long the worker can take back a tap. */
export const UNDO_MS = 10_000;

interface UndoState {
  kind: "condition" | "issue";
  code: string;
  label: string;
  issue?: OpenIssue;
}

export interface IssueChipsProps {
  conditions: string[];
  issues: OpenIssue[];
  lang: Lang;
  copy: Copy;
  onResolveCondition: (code: string) => void;
  onRestoreCondition: (code: string) => void;
  onResolveIssue: (issue: OpenIssue) => void;
  onRestoreIssue: (issue: OpenIssue) => void;
  onSnoozeIssue: (issue: OpenIssue) => void;
}

/**
 * One chip per still-relevant condition or open illness, with a large "cured"
 * button and a "still there" button. Every control pairs an icon, a word and a
 * colour; colour alone never carries the meaning. A cure can be undone for ten
 * seconds, and everything here works from local data with no network.
 */
export default function IssueChips({
  conditions,
  issues,
  lang,
  copy,
  onResolveCondition,
  onRestoreCondition,
  onResolveIssue,
  onRestoreIssue,
  onSnoozeIssue,
}: IssueChipsProps) {
  const [undo, setUndo] = useState<UndoState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const undoTimer = useRef<number | null>(null);
  const noticeTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (undoTimer.current !== null) window.clearTimeout(undoTimer.current);
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    },
    [],
  );

  const armUndo = (next: UndoState) => {
    if (undoTimer.current !== null) window.clearTimeout(undoTimer.current);
    setUndo(next);
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
  };

  const showNotice = (text: string) => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    setNotice(text);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4000);
  };

  const resolveCondition = (code: string) => {
    onResolveCondition(code);
    armUndo({ kind: "condition", code, label: conditionLabel(code, lang) });
  };

  const resolveIssue = (issue: OpenIssue) => {
    onResolveIssue(issue);
    armUndo({
      kind: "issue",
      code: issue.code,
      label: issueLabel(issue.code, lang),
      issue,
    });
  };

  const undoLast = () => {
    if (undoTimer.current !== null) window.clearTimeout(undoTimer.current);
    if (undo?.kind === "condition") onRestoreCondition(undo.code);
    if (undo?.kind === "issue" && undo.issue) onRestoreIssue(undo.issue);
    setUndo(null);
  };

  if (conditions.length === 0 && issues.length === 0 && !undo && !notice) return null;

  return (
    <section className="issuechips" aria-label={copy.issueChipsLabel}>
      <ul className="issuechips__list">
        {conditions.map((code) => {
          const label = conditionLabel(code, lang);
          return (
            <li key={`condition-${code}`} className="issuechip issuechip--condition">
              <p className="issuechip__head">
                <span aria-hidden="true">◆</span> {copy.knownCondition}
                <span className="issuechip__name">{label}</span>
              </p>
              <div className="issuechip__actions">
                <button
                  type="button"
                  className="issuebtn issuebtn--cured"
                  aria-label={`${copy.curedButton}: ${label}`}
                  onClick={() => resolveCondition(code)}
                >
                  <span aria-hidden="true">✓</span> {copy.curedButton}
                </button>
                <button
                  type="button"
                  className="issuebtn issuebtn--still"
                  aria-label={`${copy.stillButton}: ${label}`}
                  onClick={() => showNotice(copy.stillNotice)}
                >
                  <span aria-hidden="true">●</span> {copy.stillButton}
                </button>
              </div>
            </li>
          );
        })}

        {issues.map((issue) => {
          const label = issueLabel(issue.code, lang);
          return (
            <li key={`issue-${issue.code}`} className="issuechip issuechip--issue">
              <p className="issuechip__head">
                <span aria-hidden="true">✦</span> {copy.openIssue}
                <span className="issuechip__name">{label}</span>
              </p>
              <div className="issuechip__actions">
                <button
                  type="button"
                  className="issuebtn issuebtn--cured"
                  aria-label={`${copy.curedButton}: ${label}`}
                  onClick={() => resolveIssue(issue)}
                >
                  <span aria-hidden="true">✓</span> {copy.curedButton}
                </button>
                <button
                  type="button"
                  className="issuebtn issuebtn--still"
                  aria-label={`${copy.stillButton}: ${label}`}
                  onClick={() => {
                    onSnoozeIssue(issue);
                    showNotice(copy.stillNotice);
                  }}
                >
                  <span aria-hidden="true">●</span> {copy.stillButton}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {undo ? (
        <p className="issuechips__undo" role="status">
          <span>
            {undo.label}: {copy.curedButton}
          </span>
          <button type="button" className="pill pill--outline pill--tight" onClick={undoLast}>
            <span aria-hidden="true">↶</span> {copy.undoLabel}
          </button>
        </p>
      ) : null}

      {notice && !undo ? (
        <p className="issuechips__notice" role="status">
          {notice}
        </p>
      ) : null}
    </section>
  );
}
