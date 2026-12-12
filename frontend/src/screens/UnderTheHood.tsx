/**
 * The architecture, for a reader who wants to see the real calls.
 *
 * Two things at once: a map of the pipeline that gains detail as you zoom in,
 * and, under it, the actual trace of one request — URL, status, latency and the
 * payload each tier returned. The map is illustrative; the trace is not.
 */

import { useMemo, useState } from "react";

import type { ExtractResponse, TraceStep } from "../api/types";

interface Props {
  initialText: string;
  onRun: (text: string) => Promise<ExtractResponse>;
}

interface Node {
  id: string;
  title: string;
  sub: string;
  /** Only shown at the deepest zoom: implementation detail. */
  deep?: string;
}

interface Layer {
  id: string;
  title: string;
  caption: string;
  nodes: Node[];
}

const LAYERS: Layer[] = [
  {
    id: "device",
    title: "Device",
    caption: "Phone · PWA or APK",
    nodes: [
      {
        id: "mic",
        title: "Speech in",
        sub: "Web Speech API, hi-IN",
        deep: "Chrome recogniser, continues across pauses; 10 s no-speech window. Failed phrases are kept, not dropped.",
      },
      {
        id: "local",
        title: "IndexedDB",
        sub: "visits, patients, failed notes",
        deep: "Per-account cache; offline-lite extraction when the server is unreachable.",
      },
    ],
  },
  {
    id: "api",
    title: "API",
    caption: "FastAPI on the Space",
    nodes: [
      {
        id: "http",
        title: "POST /api/extract",
        sub: "auth · validation · rate limits",
        deep: "Pydantic bounds the transcript to 2,000 chars; ASR confidence NaN/0 falls back to a documented default.",
      },
      {
        id: "router",
        title: "Track router",
        sub: "ANC · HBNC · GENERAL",
        deep: "Trigger words plus the extracted fields decide the track; the track decides which fields are even allowed to survive.",
      },
    ],
  },
  {
    id: "engines",
    title: "Extraction tiers",
    caption: "Parallel, then reconciled",
    nodes: [
      {
        id: "rules",
        title: "Rules",
        sub: "pattern tables · measurements.json",
        deep: "Condition, procedure, medicine and reading patterns; produces a span and a match type for every field.",
      },
      {
        id: "gliner",
        title: "GLiNER Space",
        sub: "fastino/gliner2.5-multi-v1 · HTTP",
        deep: "Submitted in parallel with the rules, resolved after scoring. Fills only empty fields; 3 failures open the circuit for 60 s; preserves are stripped of digit runs before they leave.",
      },
      {
        id: "llm",
        title: "LLM",
        sub: "openai/gpt-oss-120b · Groq",
        deep: "Only called when a required field is missing or a slot is in conflict. Any failure leaves the rule result intact.",
      },
      {
        id: "arb",
        title: "Per-slot arbitration",
        sub: "decided_by provenance",
        deep: "A rule/GLiNER disagreement on one slot goes to the model, guarded by type and range checks only.",
      },
    ],
  },
  {
    id: "decide",
    title: "Decision",
    caption: "What the worker sees",
    nodes: [
      {
        id: "score",
        title: "Confidence",
        sub: "ASR · agreement · plausibility",
        deep: "Calibrated per field; BP and dates can never go green below 0.85.",
      },
      {
        id: "plan",
        title: "Read-back planner",
        sub: "at most 3 questions",
        deep: "Risk-ranked, skippable where safe; only missing values the patient's profile justifies asking for.",
      },
      {
        id: "danger",
        title: "Danger rules",
        sub: "reviewed_by_clinician: false",
        deep: "Illustrative seeds, not clinical advice; re-checked after corrections, before saving.",
      },
      {
        id: "response",
        title: "Response",
        sub: "fields · plan · alerts · meta",
        deep: "meta carries engine, tiers_used, gliner_status, conflicts and, when asked, the trace.",
      },
    ],
  },
  {
    id: "store",
    title: "Persistence",
    caption: "Local first",
    nodes: [
      {
        id: "sync",
        title: "/api/sync",
        sub: "HF dataset behind the Space",
        deep: "Queue flushes on reconnect; a local pending copy is never overwritten by an older server row.",
      },
      {
        id: "summary",
        title: "/api/summary",
        sub: "3 s budget, optional",
        deep: "Saving never waits on the summary; a timeout saves the visit without one.",
      },
    ],
  },
];

// Start zoomed out: the shape first, then detail on the way in.
const DEFAULT_ZOOM = 0.8;
const MIN_ZOOM = 0.55;
const MAX_ZOOM = 2.4;

/** 0: layers and titles, 1: sub-labels, 2: implementation detail. */
function detailFor(zoom: number): 0 | 1 | 2 {
  if (zoom < 0.9) return 0;
  if (zoom < 1.5) return 1;
  return 2;
}

function Json({ value }: { value: unknown }) {
  if (value === undefined || value === null) return null;
  return <pre className="uth__json">{JSON.stringify(value, null, 2).slice(0, 1400)}</pre>;
}

function Step({ step }: { step: TraceStep }) {
  return (
    <li className={`uth__step uth__step--${step.stage}`}>
      <div className="uth__step-head">
        <span className="uth__stage">{step.stage}</span>
        {step.method ? <span className="uth__method">{step.method}</span> : null}
        {step.url ? <code className="uth__url">{step.url}</code> : null}
        {step.model ? <span className="uth__model">{step.model}</span> : null}
        <span className="uth__meta">
          {step.http_status ? `HTTP ${step.http_status}` : (step.status ?? "")}
          {step.ms !== undefined ? ` · ${Math.round(step.ms)} ms` : ""}
        </span>
      </div>
      {step.summary ? <p className="uth__summary">{step.summary}</p> : null}
      {step.request_body ? (
        <details className="uth__fold">
          <summary>request</summary>
          <Json value={step.request_body} />
        </details>
      ) : null}
      {step.output !== undefined ? (
        <details className="uth__fold">
          <summary>response</summary>
          <Json value={step.output} />
        </details>
      ) : null}
    </li>
  );
}

export default function UnderTheHood({ initialText, onRun }: Props) {
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [ms, setMs] = useState<number | null>(null);

  const detail = detailFor(zoom);
  const level = detail === 0 ? "Overview" : detail === 1 ? "Detail" : "Deep";

  const active = useMemo(() => {
    const set = new Set<string>(["http", "rules", "response"]);
    if (!result) return set;
    const tiers = result.meta.tiers_used ?? ["rules"];
    if (tiers.includes("gliner")) set.add("gliner");
    if (tiers.includes("llm") || (result.meta.engine ?? "").includes("llm")) set.add("llm");
    if ((result.meta.gliner_conflicts ?? 0) > 0) set.add("arb");
    if (result.readback_plan.length > 0) set.add("plan");
    if (result.danger_alerts.length > 0) set.add("danger");
    return set;
  }, [result]);

  const run = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    const started = performance.now();
    try {
      const response = await onRun(text.trim());
      setResult(response);
      setMs(performance.now() - started);
    } catch {
      setError("The request failed. The map below still describes the path it would take.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen screen--uth">
      <header className="screen__head">
        <h1 className="screen__title">Under the hood</h1>
        <p className="screen__hint">
          Every call this app makes, and what it sent and got back. Zoom in for more detail, out
          for the shape of it.
        </p>
      </header>

      <section className="uth__toolbar" aria-label="Diagram zoom">
        <button
          type="button"
          className="pill pill--outline pill--tight"
          onClick={() => setZoom((value) => Math.max(MIN_ZOOM, Math.round((value - 0.25) * 100) / 100))}
          aria-label="Zoom out"
        >
          −
        </button>
        <span className="uth__level" role="status">
          {level} · {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          className="pill pill--outline pill--tight"
          onClick={() => setZoom((value) => Math.min(MAX_ZOOM, Math.round((value + 0.25) * 100) / 100))}
          aria-label="Zoom in"
        >
          +
        </button>
        <button
          type="button"
          className="linkbtn"
          onClick={() => setZoom(DEFAULT_ZOOM)}
        >
          reset
        </button>
      </section>

      <div className="uth__scroller">
        <div className="uth__canvas" style={{ transform: `scale(${zoom})` }}>
          {LAYERS.map((layer, index) => (
            <div className="uth__layer" key={layer.id}>
              <div className="uth__layer-head">
                <h2 className="uth__layer-title">{layer.title}</h2>
                {detail > 0 ? <p className="uth__caption">{layer.caption}</p> : null}
              </div>
              {layer.nodes.map((node) => (
                <div
                  key={node.id}
                  className={`uth__node${active.has(node.id) ? " uth__node--active" : ""}`}
                  data-node={node.id}
                >
                  <span className="uth__node-title">{node.title}</span>
                  {detail > 0 ? <span className="uth__node-sub">{node.sub}</span> : null}
                  {detail > 1 && node.deep ? <span className="uth__node-deep">{node.deep}</span> : null}
                </div>
              ))}
              {index < LAYERS.length - 1 ? (
                <span className="uth__arrow" aria-hidden="true">
                  →
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <section className="uth__live" aria-labelledby="uth-live-title">
        <h2 className="uth__live-title" id="uth-live-title">
          Run it for real
        </h2>
        <p className="screen__hint">
          The same sentence the Home screen suggests. Press run and the nodes that actually fired
          light up, with each call underneath.
        </p>
        <textarea
          className="uth__input"
          value={text}
          rows={4}
          aria-label="Transcript to run"
          onChange={(event) => setText(event.target.value)}
        />
        <div className="uth__actions">
          <button
            type="button"
            className="pill pill--solid"
            onClick={() => void run()}
            disabled={busy || !text.trim()}
          >
            {busy ? "Running…" : "Run"}
          </button>
          {ms !== null ? <span className="uth__meta">round trip {Math.round(ms)} ms</span> : null}
        </div>

        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}

        {result ? (
          <>
            <div className="uth__summarybar">
              <span className="chip">{result.fields.length} fields</span>
              <span className="chip">{result.meta.engine ?? "rules"}</span>
              <span className="chip">gliner: {result.meta.gliner_status ?? "disabled"}</span>
              <span className="chip">{result.readback_plan.length} asked</span>
              <span className="chip">{result.danger_alerts.length} alerts</span>
            </div>
            <p className="uth__normalized">normalised: “{result.normalized_transcript}”</p>
            <ul className="uth__steps">
              {(result.meta.trace ?? []).map((step, index) => (
                <Step key={`${step.stage}-${index}`} step={step} />
              ))}
            </ul>
            {(result.meta.trace ?? []).length === 0 ? (
              <p className="screen__hint">
                The server returned no trace. Restart the Space so the new build is serving.
              </p>
            ) : null}
          </>
        ) : null}
      </section>
    </div>
  );
}
