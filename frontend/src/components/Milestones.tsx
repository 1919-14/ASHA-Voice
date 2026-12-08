import { isoToday, type Lang, type VisitRecord } from "../api/types";
import incentives from "../data/incentives.json";
import {
  formatInr,
  milestoneProgress,
  type IncentiveData,
} from "../lib/milestones";

const DATA = incentives as unknown as IncentiveData;

const TITLE: Record<Lang, { title: string; hint: string; due: string; complete: string; none: string }> = {
  hinglish: {
    title: "Is mahine ke milestones",
    hint: "Sirf is phone ke saved visits se · amount sirf official source hone par",
    due: "baaki",
    complete: "poore",
    none: "Is mahine abhi koi matching visit nahi.",
  },
  en: {
    title: "Milestones this month",
    hint: "From saved visits on this phone only · money appears only with an official source",
    due: "due",
    complete: "complete",
    none: "No matching visit yet this month.",
  },
  hi: {
    title: "इस महीने के माइलस्टोन",
    hint: "सिर्फ इस फ़ोन की सेव विज़िट से · राशि सिर्फ आधिकारिक स्रोत होने पर",
    due: "बाकी",
    complete: "पूरे",
    none: "इस महीने अभी कोई matching visit नहीं।",
  },
};

export default function Milestones({
  records,
  lang = "hinglish",
  today = isoToday(),
}: {
  records: VisitRecord[];
  lang?: Lang;
  today?: string;
}) {
  const words = TITLE[lang];
  const rows = milestoneProgress(records, today, DATA, lang);
  return (
    <section className="sectioncard milestones" aria-labelledby="milestones-title">
      <div className="milestones__head">
        <h2 className="metrics__group" id="milestones-title">
          {words.title}
        </h2>
        <p className="screen__hint">{words.hint}</p>
      </div>
      <div className="milestones__grid">
        {rows.map((row) => (
          <div className="milestone" key={row.id}>
            <span className="milestone__label">{row.label}</span>
            <span className="milestone__value">
              {row.completed}
              {row.target !== null ? ` / ${row.target}` : ""}
            </span>
            {row.target !== null ? (
              <span className="milestone__meta">
                {row.due === 0 ? words.complete : `${row.due} ${words.due}`}
              </span>
            ) : null}
            {row.amountInr !== null ? (
              <span className="milestone__money">
                {formatInr(row.amountInr)}
                <span className="milestone__source"> · {row.source}</span>
              </span>
            ) : null}
          </div>
        ))}
      </div>
      {rows.every((row) => row.completed === 0) ? (
        <p className="screen__hint">{words.none}</p>
      ) : null}
      <p className="milestones__note">
        Workflow targets only. No amount is an entitlement, earnings estimate, or official
        incentive claim; an amount appears only when a sourced figure is entered.
      </p>
    </section>
  );
}
