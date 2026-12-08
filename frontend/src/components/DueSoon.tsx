import { useMemo } from "react";

import type { Lang } from "../api/types";
import InfoTip from "./InfoTip";
import type { VisitRecord } from "../api/types";
import {
  buildDueSoon,
  dueLabel,
  groupDueSoon,
  type DueBucket,
  type DueItem,
} from "../lib/dueSoon";
import { isoToday } from "../api/types";
import type { Patient } from "../lib/patients";

export interface DueSoonProps {
  patients: Patient[];
  records: VisitRecord[];
  lang: Lang;
  onStartVisit: (patientId: string) => void;
  /** Tests can pin the date; the app uses the local calendar day. */
  today?: string;
}

const WORDS: Record<
  Lang,
  {
    title: string;
    hint: string;
    info: string;
    infoLabel: string;
    overdue: string;
    today: string;
    next7: string;
    next30: string;
    notDue: string;
    window: string;
    start: string;
    empty: string;
    noUpcoming: string;
    noSchedule: string;
    unscheduled: string;
    review: string;
    visits: string;
  }
> = {
  hinglish: {
    title: "Due soon",
    hint: "LMP/DOB se ANC/HBNC window. Visit mein likhi agli tareekh neeche alag dikhti hai.",
    info:
      "Due Soon = LMP/DOB se banayi gayi ANC/HBNC window. Ye koi saved appointment nahi hai; visit mein likhi next_visit date neeche 'Agli visit ki tareekh' mein dikhti hai.",
    infoLabel: "Due Soon ke baare mein",
    overdue: "Der ho gayi",
    today: "Aaj",
    next7: "Agle 7 din",
    next30: "Agle 30 din",
    notDue: "Abhi due nahi",
    window: "Window",
    start: "Visit shuru karein",
    empty: "Koi local patient nahi. Pehli visit save karein.",
    noUpcoming: "Is demo schedule mein koi agli window nahi bachi.",
    noSchedule:
      "In patients ke paas LMP/DOB nahi hai, isliye ANC/HBNC window nahi banayi. Neeche visit ki agli tareekh dekhein.",
    unscheduled: "Bina LMP/DOB ke patient ka schedule nahi bana.",
    review: "Demo schedule · clinician review pending",
    visits: "visits",
  },
  en: {
    title: "Due soon",
    hint: "ANC/HBNC windows from LMP/DOB. A recorded next-visit date is shown separately below.",
    info:
      "Due Soon is an ANC/HBNC window calculated from LMP/DOB. It is not a saved appointment; the next_visit date recorded during a visit appears below under 'Next visit date'.",
    infoLabel: "About Due Soon",
    overdue: "Overdue",
    today: "Today",
    next7: "Next 7 days",
    next30: "Next 30 days",
    notDue: "Not due yet",
    window: "Window",
    start: "Start visit",
    empty: "No local patients yet. Save the first visit.",
    noUpcoming: "No upcoming window is left in this demo schedule.",
    noSchedule:
      "These patients have no LMP/DOB, so no ANC/HBNC window is guessed. Use their recorded next-visit date below.",
    unscheduled: "No LMP/DOB anchor, so no schedule is guessed.",
    review: "Demo schedule · clinician review pending",
    visits: "visits",
  },
  hi: {
    title: "जल्द देय",
    hint: "LMP/DOB से ANC/HBNC विंडो। विज़िट में लिखी अगली तारीख नीचे अलग दिखती है।",
    info:
      "Due Soon = LMP/DOB से बनी ANC/HBNC विंडो। यह सेव की गई अपॉइंटमेंट नहीं है; विज़िट में लिखी next_visit तारीख नीचे 'अगली विज़िट की तारीख' में दिखती है।",
    infoLabel: "Due Soon के बारे में",
    overdue: "देर हो गई",
    today: "आज",
    next7: "अगले 7 दिन",
    next30: "अगले 30 दिन",
    notDue: "अभी देय नहीं",
    window: "विंडो",
    start: "विज़िट शुरू करें",
    empty: "अभी कोई स्थानीय मरीज़ नहीं। पहली विज़िट सेव करें।",
    noUpcoming: "इस डेमो शेड्यूल में अगली विंडो नहीं बची।",
    noSchedule:
      "इन मरीज़ों के पास LMP/DOB नहीं है, इसलिए ANC/HBNC विंडो नहीं बनाई। नीचे विज़िट की अगली तारीख देखें।",
    unscheduled: "LMP/DOB नहीं है, इसलिए शेड्यूल अनुमान नहीं लगाया।",
    review: "डेमो शेड्यूल · चिकित्सक समीक्षा बाकी",
    visits: "विज़िट",
  },
};

const GROUP_ORDER: DueBucket[] = ["overdue", "today", "soon", "later", "not_due"];

function dayLabel(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  // The ASHA workflow is India-first; pin the locale so the two-day window is
  // rendered the same way on every test machine and in every browser.
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function groupTitle(bucket: DueBucket, words: (typeof WORDS)[Lang]): string {
  if (bucket === "overdue") return words.overdue;
  if (bucket === "today") return words.today;
  if (bucket === "soon") return words.next7;
  if (bucket === "later") return words.next30;
  return words.notDue;
}

function bucketClass(bucket: DueBucket): string {
  return bucket === "not_due" ? "later" : bucket;
}

export default function DueSoon({
  patients,
  records,
  lang,
  onStartVisit,
  today,
}: DueSoonProps) {
  const words = WORDS[lang];
  const day = useMemo(() => today ?? isoToday(), [today]);
  const result = useMemo(
    () => buildDueSoon(patients, records, day),
    [patients, records, day],
  );
  const groups = useMemo(() => groupDueSoon(result.items), [result.items]);
  const hasItems = result.items.length > 0;

  const renderGroup = (bucket: DueBucket, items: DueItem[]) => {
    if (items.length === 0) return null;
    return (
      <div className="due__group" key={bucket}>
        <h3 className={`due__group-title due__group-title--${bucketClass(bucket)}`}>
          {groupTitle(bucket, words)} <span className="due__count">{items.length}</span>
        </h3>
        <ul className="due__list">
          {items.map((item) => (
            <li key={`${item.patientId}-${item.windowId}`} className="due__item">
              <div className="due__who">
                <span className="due__name">{item.name}</span>
                <span className="due__village">{item.village}</span>
              </div>
              <p className="due__meta">
                <strong>{dueLabel(item, lang)}</strong> · {words.visits}{" "}
                {item.visitNumber}/{item.visitCount}
              </p>
              <p className="due__meta">
                {words.window}: {dayLabel(item.windowStart)} – {dayLabel(item.windowEnd)}
              </p>
              <button
                type="button"
                className="linkbtn due__action"
                onClick={() => onStartVisit(item.patientId)}
              >
                {words.start}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <section className="sectioncard due" aria-label={words.title}>
      <div className="due__head">
        <div className="due__title-row">
          <h2 className="metrics__group">{words.title}</h2>
          <InfoTip label={words.infoLabel} text={words.info} />
        </div>
        <span className={`due__review due__review--${result.reviewedByClinician ? "ok" : "demo"}`}>
          {words.review}
        </span>
      </div>
      <p className="screen__hint">{words.hint}</p>

      {hasItems ? (
        <div className="due__groups">
          {GROUP_ORDER.map((bucket) => {
            if (bucket === "overdue") return renderGroup(bucket, groups.overdue);
            if (bucket === "today") return renderGroup(bucket, groups.today);
            if (bucket === "soon") return renderGroup(bucket, groups.next7);
            if (bucket === "later") return renderGroup(bucket, groups.next30);
            return renderGroup(bucket, groups.notDue);
          })}
        </div>
      ) : (
        <p className="screen__hint">
          {patients.length === 0
            ? words.empty
            : result.unscheduled.length === patients.length
              ? words.noSchedule
              : words.noUpcoming}
        </p>
      )}

      {result.unscheduled.length > 0 ? (
        <p className="due__unscheduled">
          {result.unscheduled.length} {words.unscheduled}
        </p>
      ) : null}
    </section>
  );
}
