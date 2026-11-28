import type { Lang } from "../api/types";
import StatusBadge from "../components/StatusBadge";
import { fieldLabel, type Copy } from "../i18n";
import type { VisitState } from "../state/visitMachine";

export interface ReviewProps {
  state: VisitState;
  copy: Copy;
  onContinue: () => void;
  onCancel: () => void;
}

export default function Review({ state, copy, onContinue, onCancel }: ReviewProps) {
  return (
    <div className="screen screen--review">
      <header className="screen__head">
        <h1 className="screen__title">{copy.reviewTitle}</h1>
        <p className="screen__hint">{copy.reviewHint}</p>
      </header>

      {state.fields.length === 0 ? (
        <p className="alert" role="alert">
          {copy.nothingFound}
        </p>
      ) : null}

      <ul className="fields">
        {state.fields.map((entry) => (
          <li key={entry.field.name} className="fieldcard glass">
            <div className="fieldcard__top">
              <span className="fieldcard__label">
                {fieldLabel(entry.field.name, state.lang as Lang)}
              </span>
              <StatusBadge status={entry.status} lang={state.lang} />
            </div>

            <p className="fieldcard__value">{entry.display}</p>

            <div className="confidence">
              <span className="confidence__label">
                {copy.confidence} {Math.round(entry.field.confidence * 100)}%
              </span>
              <span
                className="confidence__bar"
                role="img"
                aria-label={`${copy.confidence} ${Math.round(entry.field.confidence * 100)}%`}
              >
                <span
                  className={`confidence__fill confidence__fill--${entry.status}`}
                  style={{ width: `${Math.round(entry.field.confidence * 100)}%` }}
                />
              </span>
            </div>
          </li>
        ))}
      </ul>

      {state.plan.length > 0 ? (
        <p className="screen__hint">
          {copy.needsCheck}: {state.plan.length}
        </p>
      ) : null}

      <div className="screen__actions">
        {state.fields.length === 0 ? (
          <button type="button" className="pill pill--solid" onClick={onCancel}>
            {copy.retry}
          </button>
        ) : (
          <button type="button" className="pill pill--solid" onClick={onContinue}>
            {copy.continueLabel}
          </button>
        )}
        <button type="button" className="pill pill--outline" onClick={onCancel}>
          {copy.cancel}
        </button>
      </div>
    </div>
  );
}
