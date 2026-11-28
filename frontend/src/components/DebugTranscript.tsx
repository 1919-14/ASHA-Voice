/**
 * Dev-only: export exactly what the microphone said.
 *
 * Exists so a human can copy real Chrome transcripts into
 * `backend/tests/fixtures/real_chrome_transcripts.json` (human task H-1) without
 * hand-writing the JSON. Shown only with `?debug=1`, a stored toggle, or a dev build.
 */

import { useState } from "react";

import type { TranscriptExport } from "../lib/storage";

export interface DebugTranscriptProps {
  capture: TranscriptExport | null;
  label: string;
  copyLabel: string;
  copiedLabel: string;
}

export default function DebugTranscript({
  capture,
  label,
  copyLabel,
  copiedLabel,
}: DebugTranscriptProps) {
  const [copied, setCopied] = useState(false);
  const json = capture
    ? JSON.stringify(capture, null, 2)
    : JSON.stringify({ text: "", alternatives: [], asr_confidence: null, lang: "hinglish" }, null, 2);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be refused; the textarea below is the fallback.
      setCopied(false);
    }
  };

  return (
    <details className="debug">
      <summary className="debug__summary">{label}</summary>
      <div className="debug__body">
        <textarea className="debug__out" readOnly value={json} rows={8} aria-label={label} />
        <button type="button" className="pill pill--outline" onClick={copy}>
          {copied ? copiedLabel : copyLabel}
        </button>
      </div>
    </details>
  );
}
