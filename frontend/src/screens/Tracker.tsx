import { useMemo, useState } from "react";

import { isoToday, type Lang, type VisitRecord } from "../api/types";
import DueSoon from "../components/DueSoon";
import InfoTip from "../components/InfoTip";
import Milestones from "../components/Milestones";
import type { Copy } from "../i18n";
import type { Patient } from "../lib/patients";
import { lastDays, wholeMonth } from "../lib/dates";
import {
  activeDeadlines,
  surveyBounds,
  surveysInRange,
  untrackedInRange,
  validRange,
  type DateRange,
  type Deadline,
  type DeadlineBucket,
} from "../lib/tracker";

export interface TrackerProps {
  records: VisitRecord[];
  patients?: Patient[];
  lang?: Lang;
  copy: Copy;
  onStartVisit: () => void;
  onStartPatient?: (patientId: string) => void;
  onOpenSummary?: () => void;
}

type Preset = "7" | "30" | "month" | "all" | "custom";

const PRESETS: { id: Preset; label: keyof Copy }[] = [
  { id: "7", label: "range7" },
  { id: "30", label: "range30" },
  { id: "month", label: "rangeThisMonth" },
  { id: "all", label: "rangeAll" },
];

const INFO: Record<
  Lang,
  { dueSoon: string; nextVisit: string }
> = {
  hinglish: {
    dueSoon:
      "Due Soon = LMP/DOB se banayi gayi ANC/HBNC window. Ye saved appointment nahi hai; visit mein likhi date neeche 'Agli visit ki tareekh' mein dikhti hai.",
    nextVisit:
      "Agli visit ki tareekh = visit ke andar save ki gayi next_visit date. Due Soon ek care-track window hai; dono alag source hain.",
  },
  en: {
    dueSoon:
      "Due Soon is an ANC/HBNC window calculated from LMP/DOB. It is not a saved appointment; the next_visit date recorded during a visit appears below as 'Next visit date'.",
    nextVisit:
      "Next visit date is the next_visit date saved inside a visit. Due Soon is a care-track window; the two dates come from different sources.",
  },
  hi: {
    dueSoon:
      "Due Soon = LMP/DOB से बनी ANC/HBNC विंडो। यह सेव की गई अपॉइंटमेंट नहीं है; विज़िट में लिखी next_visit तारीख नीचे 'अगली विज़िट की तारीख' में दिखती है।",
    nextVisit:
      "अगली विज़िट की तारीख = विज़िट के अंदर सेव की गई next_visit तारीख। Due Soon एक care-track विंडो है; दोनों अलग स्रोत हैं।",
  },
};

const BUCKET_ICON: Record<DeadlineBucket, string> = {
  overdue: "!",
  today: "●",
  soon: "↑",
  later: "·",
};

const BUCKET_WORD: Record<DeadlineBucket, keyof Copy> = {
  overdue: "statusOverdue",
  today: "statusToday",
  soon: "statusSoon",
  later: "statusLater",
};

/** A date-only value in the worker's local calendar, never shifted by UTC. */
function formatDay(iso: string): string {
  const parts = iso.split("-").map(Number);
  const [year, month, day] = parts;
  if (year === undefined || month === undefined || day === undefined) return iso;
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return iso;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function daysText(deadline: Deadline, copy: Copy): string {
  if (deadline.bucket === "overdue") {
    return `${Math.abs(deadline.daysUntil)} ${copy.daysOverdue}`;
  }
  if (deadline.daysUntil === 0) return copy.statusToday;
  return `${deadline.daysUntil} ${deadline.daysUntil === 1 ? copy.dayLeft : copy.daysLeft}`;
}

export default function Tracker({
  records,
  patients = [],
  lang = "hinglish",
  copy,
  onStartVisit,
  onStartPatient,
  onOpenSummary,
}: TrackerProps) {
  const today = useMemo(() => isoToday(), []);
  const [preset, setPreset] = useState<Preset>("30");
  // The dates the worker is choosing, and the dates the counts were made for.
  // They differ until Check is pressed, so a half-picked range never shows
  // half-filtered tiles that look like real totals.
  const [draft, setDraft] = useState<DateRange>(() => lastDays(today, 30));
  const [range, setRange] = useState<DateRange>(() => lastDays(today, 30));
  const [checked, setChecked] = useState(true);

  const choosePreset = (next: Preset) => {
    setPreset(next);
    setChecked(false);
    if (next === "7") {
      setDraft(lastDays(today, 7));
    } else if (next === "30") {
      setDraft(lastDays(today, 30));
    } else if (next === "month") {
      setDraft(wholeMonth(today));
    } else {
      setDraft(surveyBounds(records) ?? lastDays(today, 30));
    }
  };

  const setFrom = (from: string) => {
    setPreset("custom");
    setChecked(false);
    setDraft((current) => ({ ...current, from }));
  };
  const setTo = (to: string) => {
    setPreset("custom");
    setChecked(false);
    setDraft((current) => ({ ...current, to }));
  };

  const draftValid = validRange(draft);
  const check = () => {
    if (!draftValid) return;
    setRange(draft);
    setChecked(true);
  };

  const valid = validRange(range);
  // A reversed draft shows dashes rather than the previous range's totals: a
  // number sitting next to a red error reads as if it were the answer.
  const show = valid && draftValid;
  const surveys = valid ? surveysInRange(records, range) : 0;
  const untracked = valid ? untrackedInRange(records, range) : 0;
  const deadlines = useMemo(() => activeDeadlines(records, today), [records, today]);

  return (
    <div className="screen screen--tracker">
      <header className="screen__head">
        <h1 className="screen__title">{copy.trackerTitle}</h1>
        <p className="screen__hint">{copy.trackerHint}</p>
        {onOpenSummary ? (
          <div className="screen__actions">
            <button type="button" className="pill pill--outline pill--tight" onClick={onOpenSummary}>
              ANM register summary
            </button>
          </div>
        ) : null}
      </header>

      <section className="sectioncard" aria-label={copy.rangeLabel}>
        <div className="segmented">
          {PRESETS.map((option) => (
            <button
              key={option.id}
              type="button"
              className="pill pill--outline pill--tight"
              aria-pressed={preset === option.id}
              onClick={() => choosePreset(option.id)}
            >
              {copy[option.label]}
            </button>
          ))}
        </div>

        <div className="tracker__dates">
          <label className="tracker__date">
            <span>{copy.fromLabel}</span>
            <input
              type="date"
              className="typing__input"
              value={draft.from}
              max={draft.to || undefined}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label className="tracker__date">
            <span>{copy.toLabel}</span>
            <input
              type="date"
              className="typing__input"
              value={draft.to}
              min={draft.from || undefined}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
        </div>

        <button
          type="button"
          className="pill pill--solid tracker__check"
          onClick={check}
          disabled={!draftValid}
        >
          {copy.trackerCheck}
        </button>
        <p className="screen__hint">{checked ? copy.trackerCheckedHint : copy.trackerCheckHint}</p>

        {draftValid ? null : (
          <p className="alert alert--quiet" role="alert">
            {copy.rangeInvalid}
          </p>
        )}
      </section>

      <DueSoon
        patients={patients}
        records={records}
        lang={lang}
        onStartVisit={(patientId) => {
          if (onStartPatient) onStartPatient(patientId);
          else onStartVisit();
        }}
      />

      <div className="tiles">
        <div className="tile">
          <span className="tile__value">{show ? surveys : "—"}</span>
          <span className="tile__label">{copy.surveysLabel}</span>
        </div>
        <div className="tile">
          <span className="tile__value">{show ? untracked : "—"}</span>
          <span className="tile__label">{copy.untrackedLabel}</span>
        </div>
      </div>

      <Milestones records={records} lang={lang} today={today} />

      <section className="sectioncard">
        <div className="tracker__heading">
          <h2 className="metrics__group">{copy.deadlineTitle}</h2>
          <InfoTip
            label={
              lang === "en"
                ? "About the next visit date"
                : lang === "hi"
                  ? "अगली विज़िट की तारीख के बारे में"
                  : "Agli visit ki tareekh ke baare mein"
            }
            text={INFO[lang].nextVisit}
          />
        </div>
        <p className="screen__hint">
          {copy.deadlineHint} · {deadlines.length} {copy.patientsLabel}
        </p>

        {deadlines.length === 0 ? (
          <p className="screen__hint">{copy.deadlineEmpty}</p>
        ) : (
          <ul className="deadlines">
            {deadlines.map((deadline) => (
              <li key={deadline.key} className={`deadline deadline--${deadline.bucket}`}>
                <div className="deadline__top">
                  <span className="deadline__who">
                    <span className="deadline__name">{deadline.name}</span>
                    {deadline.village ? (
                      <span className="deadline__village">{deadline.village}</span>
                    ) : null}
                  </span>
                  <span className={`deadline__badge deadline__badge--${deadline.bucket}`}>
                    <span aria-hidden="true">{BUCKET_ICON[deadline.bucket]}</span>{" "}
                    {copy[BUCKET_WORD[deadline.bucket]]}
                  </span>
                </div>
                <p className="deadline__meta">
                  <strong>{copy.dueOn}:</strong> {formatDay(deadline.due)} ·{" "}
                  {daysText(deadline, copy)}
                </p>
                <p className="deadline__meta">
                  {copy.lastVisitOn}: {formatDay(deadline.lastVisit)}
                </p>
                <button type="button" className="linkbtn" onClick={onStartVisit}>
                  {copy.startVisit}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
