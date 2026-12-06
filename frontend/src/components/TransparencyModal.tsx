import { useEffect, useRef } from "react";

import type { FedLexicon, MetricsResponse, QualityResponse } from "../api/types";
import type { Copy } from "../i18n";

export interface TransparencyModalProps {
  open: boolean;
  onClose: () => void;
  copy: Copy;
  fed: FedLexicon | null;
  fedError: boolean;
  server: MetricsResponse | null;
  serverError: boolean;
  quality: QualityResponse | null;
}

function ratio(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";
}

function perVisit(part: number, visits: number): string {
  return visits > 0 ? (part / visits).toFixed(1) : "—";
}

/**
 * The provenance panel behind Metrics. It shows aggregate, non-identifying data:
 * what leaves the device, what the server has published across workers, and the
 * live audit/benchmark numbers. Nothing here is a clinical claim.
 */
export default function TransparencyModal({
  open,
  onClose,
  copy,
  fed,
  fedError,
  server,
  serverError,
  quality,
}: TransparencyModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [open]);

  if (!open) return null;

  const auditReady =
    quality !== null && quality.sample_size > 0 && quality.estimated_error_rate !== null;
  const auditInterval =
    quality && quality.wilson_low !== null && quality.wilson_high !== null
      ? `${(quality.wilson_low * 100).toFixed(1)}–${(quality.wilson_high * 100).toFixed(1)}%`
      : "—";

  return (
    <div
      className="modal"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="transparency-title"
        aria-describedby="transparency-intro"
        ref={panelRef}
      >
        <header className="modal__head">
          <div>
            <h2 className="modal__title" id="transparency-title">
              {copy.transparencyTitle}
            </h2>
            <p className="modal__intro" id="transparency-intro">
              {copy.transparencyIntro}
            </p>
          </div>
          <button
            type="button"
            className="modal__close"
            onClick={onClose}
            aria-label={copy.transparencyClose}
            ref={closeRef}
          >
            ×
          </button>
        </header>

        <div className="transparency__grid">
          <section className="transparency__card">
            <h3 className="transparency__heading">{copy.transparencyWhatLeaves}</h3>
            <p className="transparency__text">{copy.transparencyWhatLeavesBody}</p>
          </section>

          <section className="transparency__card">
            <h3 className="transparency__heading">{copy.transparencyFleet}</h3>
            <p className="transparency__text">{copy.transparencyFleetBody}</p>
            {fedError ? (
              <p className="alert" role="alert">
                {copy.transparencyFleetDown}
              </p>
            ) : (
              <>
                <dl className="transparency__stats">
                  <div>
                    <dt>{copy.transparencyDevices}</dt>
                    <dd>{fed?.devices ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>{copy.transparencyThreshold}</dt>
                    <dd>{fed?.threshold ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>{copy.transparencyPublished}</dt>
                    <dd>{fed?.entries.length ?? "—"}</dd>
                  </div>
                </dl>
                {fed && fed.entries.length > 0 ? (
                  <ul className="transparency__keys">
                    {fed.entries.slice(0, 8).map((entry) => (
                      <li key={`${entry.kind}:${entry.key}`}>
                        <span>{entry.key}</span>
                        <span>
                          {entry.devices} · {entry.count}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="transparency__empty">{copy.transparencyFleetEmpty}</p>
                )}
              </>
            )}
            <p className="transparency__note">{copy.transparencyFleetNote}</p>
          </section>

          <section className="transparency__card transparency__card--wide">
            <h3 className="transparency__heading">{copy.transparencyBenchmarks}</h3>
            <p className="transparency__text">{copy.transparencyBenchmarksBody}</p>

            {serverError ? (
              <p className="alert" role="alert">
                {copy.serverMetricsDown}
              </p>
            ) : server ? (
              <dl className="transparency__stats">
                <div>
                  <dt>{copy.transparencyReadbacksPerVisit}</dt>
                  <dd>{perVisit(server.fields_readback, server.records)}</dd>
                </div>
                <div>
                  <dt>{copy.transparencyAutoAcceptedRate}</dt>
                  <dd>{ratio(server.fields_auto_accepted, server.fields)}</dd>
                </div>
                <div>
                  <dt>{copy.medianLabel}</dt>
                  <dd>{server.median_seconds === null ? "—" : `${server.median_seconds}s`}</dd>
                </div>
              </dl>
            ) : (
              <p className="transparency__empty">…</p>
            )}

            <div className="transparency__audit">
              <h4 className="transparency__subheading">{copy.qualityLabel}</h4>
              {auditReady && quality ? (
                <>
                  <dl className="transparency__stats">
                    <div>
                      <dt>{copy.qualityEstimate}</dt>
                      <dd>{(quality.estimated_error_rate! * 100).toFixed(1)}%</dd>
                    </div>
                    <div>
                      <dt>{copy.qualitySample}</dt>
                      <dd>{quality.sample_size}</dd>
                    </div>
                    <div>
                      <dt>95% CI</dt>
                      <dd>{auditInterval}</dd>
                    </div>
                  </dl>
                  {quality.drift ? (
                    <p className="alert alert--quiet" role="status">
                      {copy.qualityDrift}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="transparency__empty">{copy.qualityEmpty}</p>
              )}
            </div>
          </section>
        </div>

        <footer className="modal__foot">
          <p>{copy.transparencyFooter}</p>
          <button type="button" className="pill pill--solid" onClick={onClose}>
            {copy.transparencyClose}
          </button>
        </footer>
      </div>
    </div>
  );
}
