/**
 * Status is never colour alone: icon, word and colour together.
 * The word is always present, so a greyscale screenshot still reads correctly.
 */

import type { ReactElement } from "react";

import type { Lang, Status } from "../api/types";
import { STATUS_LABEL } from "../state/visitMachine";

const ICONS: Record<Status, ReactElement> = {
  green: (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        d="M4 12.5l5 5L20 6.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
  amber: (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <path
        d="M9.3 9.2a2.8 2.8 0 015.4.9c0 1.9-2.7 2.2-2.7 3.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="17.4" r="1.2" fill="currentColor" />
    </svg>
  ),
  red: (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        d="M12 3.5L22 20H2L12 3.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M12 9.5v4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="12" cy="17" r="1.2" fill="currentColor" />
    </svg>
  ),
};

export interface StatusBadgeProps {
  status: Status;
  lang: Lang;
}

export default function StatusBadge({ status, lang }: StatusBadgeProps) {
  const words = STATUS_LABEL[status];
  const label = lang === "en" ? words.en : words.hinglish;

  return (
    <span className={`badge badge--${status}`}>
      {ICONS[status]}
      <span className="badge__word">{label}</span>
    </span>
  );
}
