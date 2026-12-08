import type { Copy } from "../i18n";
import { isEmergencyAlert, uniqueDangerAlerts } from "../lib/dangerDisplay";
import type { VisitState } from "../state/visitMachine";

export interface DangerScreenProps {
  state: VisitState;
  copy: Copy;
  onContinue: () => void;
}

export default function DangerScreen({ state, copy, onContinue }: DangerScreenProps) {
  const alerts = uniqueDangerAlerts(state.alerts, state.lang);
  const emergency = alerts.some(isEmergencyAlert);
  return (
    <div className="screen screen--danger">
      <section className="danger" role="alert" aria-live="assertive">
        <svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true" focusable="false">
          <path
            d="M12 3.5L22 20H2L12 3.5z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M12 9.5v4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="12" cy="17" r="1.2" fill="currentColor" />
        </svg>

        <h1 className="danger__title">{copy.dangerTitle}</h1>

        {alerts.map((alert) => (
          <p key={`${alert.rule_id}-${alert.message_hinglish}`} className="danger__message">
            {state.lang === "en" ? alert.message_en : alert.message_hinglish}
          </p>
        ))}

        {emergency ? (
          <div className="danger__referral">
            <p className="danger__referral-title">{copy.referralTitle}</p>
            <p className="danger__referral-help">{copy.referralHelp}</p>
            <a className="pill pill--solid danger__call" href="tel:108">
              {copy.call108}
            </a>
          </div>
        ) : null}

        <p className="danger__note">{copy.assists}</p>
      </section>

      <div className="screen__actions">
        <button type="button" className="pill pill--solid" onClick={onContinue}>
          {copy.continueLabel}
        </button>
      </div>
    </div>
  );
}
