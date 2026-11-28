import type { Copy } from "../i18n";
import type { VisitState } from "../state/visitMachine";

export interface SavedProps {
  state: VisitState;
  copy: Copy;
  syncState: "idle" | "syncing" | "ok" | "failed";
  onSyncNow: () => void;
  onNewVisit: () => void;
}

export default function Saved({ state, copy, syncState, onSyncNow, onNewVisit }: SavedProps) {
  const syncLabel =
    syncState === "syncing" ? copy.syncing : syncState === "failed" ? copy.syncFailed : copy.syncNow;

  return (
    <div className="screen screen--saved">
      <section className="saved">
        <svg viewBox="0 0 24 24" width="72" height="72" aria-hidden="true" focusable="false">
          <path
            d="M4 12.5l5 5L20 6.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <h1 className="saved__title">{copy.savedTitle}</h1>

        {state.pendingSync ? (
          <p className="saved__pending pill pill--outline" role="status" aria-live="polite">
            {copy.savedPending}
          </p>
        ) : (
          <p className="saved__pending pill pill--outline" role="status" aria-live="polite">
            {copy.synced}
          </p>
        )}

        <p className="saved__hint">{copy.savedHint}</p>

        <div className="saved__actions">
          {state.pendingSync ? (
            <button
              type="button"
              className="pill pill--outline"
              onClick={onSyncNow}
              disabled={syncState === "syncing"}
            >
              {syncLabel}
            </button>
          ) : null}
          <button type="button" className="pill pill--solid" onClick={onNewVisit}>
            {copy.newVisit}
          </button>
        </div>
      </section>
    </div>
  );
}
