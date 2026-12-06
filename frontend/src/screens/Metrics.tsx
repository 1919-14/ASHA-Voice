import { useCallback, useState } from "react";

import type { FedLexicon, MetricsResponse, QualityResponse } from "../api/types";
import TransparencyModal from "../components/TransparencyModal";
import type { Copy } from "../i18n";
import type { SessionMetrics } from "../lib/metrics";

export interface MetricsProps {
  session: SessionMetrics;
  server: MetricsResponse | null;
  serverError: boolean;
  quality: QualityResponse | null;
  fed: FedLexicon | null;
  fedError: boolean;
  learned: number;
  onForgetLearning: () => void;
  sharing: boolean;
  onToggleSharing: () => void;
  copy: Copy;
  onRefresh: () => void;
}

function Tile({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="tile">
      <span className="tile__value">{value}</span>
      <span className="tile__label">{label}</span>
    </div>
  );
}

export default function Metrics({
  session,
  server,
  serverError,
  quality,
  fed,
  fedError,
  learned,
  onForgetLearning,
  sharing,
  onToggleSharing,
  copy,
  onRefresh,
}: MetricsProps) {
  const [transparencyOpen, setTransparencyOpen] = useState(false);
  const closeTransparency = useCallback(() => setTransparencyOpen(false), []);

  return (
    <div className="screen screen--metrics">
      <header className="screen__head metrics__head">
        <div className="metrics__intro">
          <h1 className="screen__title">{copy.metricsTitle}</h1>
          <p className="screen__hint">{copy.metricsHint}</p>
        </div>
        <button
          type="button"
          className="pill pill--outline"
          onClick={() => setTransparencyOpen(true)}
        >
          {copy.transparencyOpen}
        </button>
      </header>

      <section className="sectioncard">
        <h2 className="metrics__group">{copy.sessionLabel}</h2>
        <div className="tiles">
          <Tile value={session.records} label={copy.recordsLabel} />
          <Tile value={session.fields} label={copy.fieldsLabel} />
          <Tile value={session.autoAccepted} label={copy.autoAcceptedLabel} />
          <Tile value={session.readback} label={copy.readbackLabel} />
          <Tile value={session.corrections} label={copy.correctedLabel} />
          <Tile
            value={session.medianSeconds === null ? "—" : `${session.medianSeconds}s`}
            label={copy.medianLabel}
          />
        </div>
      </section>

      <section className="sectioncard">
        <h2 className="metrics__group">{copy.serverLabel}</h2>
        {serverError ? (
          <p className="alert" role="alert">
            {copy.serverMetricsDown}
          </p>
        ) : server ? (
          <div className="tiles">
            <Tile value={server.records} label={copy.recordsLabel} />
            <Tile value={server.fields} label={copy.fieldsLabel} />
            <Tile value={server.fields_auto_accepted} label={copy.autoAcceptedLabel} />
            <Tile value={server.fields_readback} label={copy.readbackLabel} />
            <Tile value={server.corrections} label={copy.correctedLabel} />
            <Tile
              value={server.median_seconds === null ? "—" : `${server.median_seconds}s`}
              label={copy.medianLabel}
            />
          </div>
        ) : (
          <p className="screen__hint">…</p>
        )}
      </section>

      <section className="sectioncard">
        <h2 className="metrics__group">{copy.qualityLabel}</h2>
        {quality && quality.sample_size > 0 && quality.estimated_error_rate !== null ? (
          <div className="tiles">
            <Tile
              value={`${(quality.estimated_error_rate * 100).toFixed(1)}%`}
              label={copy.qualityEstimate}
            />
            <Tile value={quality.sample_size} label={copy.qualitySample} />
            <Tile
              value={`${((quality.wilson_low ?? 0) * 100).toFixed(1)}–${(
                (quality.wilson_high ?? 0) * 100
              ).toFixed(1)}%`}
              label="95% CI"
            />
          </div>
        ) : (
          <p className="screen__hint">{copy.qualityEmpty}</p>
        )}
        {quality?.drift ? (
          <p className="alert alert--quiet" role="status">
            {copy.qualityDrift}
          </p>
        ) : null}
      </section>

      <section className="sectioncard">
        <h2 className="metrics__group">{copy.shareLabel}</h2>
        <label className="metrics__toggle">
          <input type="checkbox" checked={sharing} onChange={onToggleSharing} />
          <span>{copy.shareToggle}</span>
        </label>
        <p className="screen__hint">{copy.shareHint}</p>
      </section>

      <section className="sectioncard">
        <h2 className="metrics__group">{copy.learnedLabel}</h2>
        <p className="screen__hint">
          {learned === 0 ? copy.learnedEmpty : `${learned} ${copy.learnedCountLabel}`}
        </p>
        <button
          type="button"
          className="pill pill--outline"
          onClick={onForgetLearning}
          disabled={learned === 0}
        >
          {copy.forgetLearning}
        </button>
      </section>

      <div className="screen__actions">
        <button type="button" className="pill pill--outline" onClick={onRefresh}>
          {copy.refresh}
        </button>
      </div>

      <TransparencyModal
        open={transparencyOpen}
        onClose={closeTransparency}
        copy={copy}
        fed={fed}
        fedError={fedError}
        server={server}
        serverError={serverError}
        quality={quality}
      />
    </div>
  );
}
