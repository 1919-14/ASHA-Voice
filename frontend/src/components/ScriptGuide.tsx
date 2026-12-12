/**
 * The order to speak in, shown as one sentence rather than a form.
 *
 * Extraction does not depend on this order; the card exists because a worker
 * who says the name, village and complaint first gets a cleaner first pass. It
 * says so plainly, so a worker who forgets the script does not think the visit
 * failed.
 */

import type { Lang } from "../api/types";
import type { Copy } from "../i18n";

export default function ScriptGuide({
  copy,
  lang,
  onTry,
}: {
  copy: Copy;
  lang: Lang;
  onTry?: () => void;
}) {
  return (
    <section className="script card" aria-labelledby="script-title">
      <div className="script__head">
        <h2 className="script__title" id="script-title">
          {copy.scriptTitle}
        </h2>
        <span className="script__hint">{copy.scriptHint}</span>
      </div>

      <ol className="script__order">
        {copy.scriptOrder.map((step, index) => (
          <li className="script__step" key={step}>
            <span className="script__num" aria-hidden="true">
              {index + 1}
            </span>
            <span lang={lang === "hi" ? "hi" : undefined}>{step}</span>
          </li>
        ))}
      </ol>

      <p className="script__example" lang={lang === "hi" ? "hi" : undefined}>
        “{copy.scriptExample}”
      </p>

      <p className="script__note">{copy.scriptNote}</p>

      {onTry ? (
        <button type="button" className="pill pill--outline pill--tight" onClick={onTry}>
          {copy.scriptTry}
        </button>
      ) : null}
    </section>
  );
}
