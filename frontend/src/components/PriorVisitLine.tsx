import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import type { Lang } from "../api/types";
import type { PriorVisitLine as PriorLine } from "../lib/priorVisit";

export interface PriorVisitLineProps {
  line: PriorLine;
  lang: Lang;
  label: string;
  speakLabel: string;
}

/**
 * One returning-patient line. It never auto-speaks: the worker must ask for it,
 * and the browser's missing-voice path leaves the line as readable text.
 */
export default function PriorVisitLine({
  line,
  lang,
  label,
  speakLabel,
}: PriorVisitLineProps) {
  const speech = useSpeechSynthesis(lang);
  if (!line.hasContent) return null;

  return (
    <section className="prior-line" aria-label={label}>
      <p className="prior-line__text" role="status">
        {line.text}
      </p>
      {speech.available ? (
        <button
          type="button"
          className="btn btn--ghost prior-line__speak"
          onClick={() => speech.speak(line.text)}
          aria-label={speakLabel}
        >
          {speech.speaking ? "◼" : "▶"} {speakLabel}
        </button>
      ) : null}
    </section>
  );
}
