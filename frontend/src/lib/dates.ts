/**
 * Date-only helpers for the survey tracker.
 *
 * A visit's `saved_at` is an instant, but a deadline is a calendar date. The app
 * stores the worker's local calendar day, so a visit saved just after midnight in
 * India is the new day, not the previous UTC day. Everything here is date-only:
 * no timezone is applied after the local day is read.
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date in YYYY-MM-DD form. */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** A date-only value as a UTC-midnight `Date`, or null when it is not a date. */
export function parseIsoDate(value: string): Date | null {
  return isIsoDate(value) ? new Date(`${value}T00:00:00Z`) : null;
}

/** The local calendar day of an instant, as YYYY-MM-DD. */
export function localIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** The local calendar day of a stored timestamp, or "" when it is unusable. */
export function dateOfTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? "" : localIsoDate(date);
}

/** Add a whole number of days to a date-only value. */
export function addDays(value: string, days: number): string {
  const date = parseIsoDate(value);
  if (!date) return value;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to`; positive when `to` is later. */
export function daysBetween(from: string, to: string): number | null {
  const start = parseIsoDate(from);
  const end = parseIsoDate(to);
  if (!start || !end) return null;
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

/** The last `days` calendar days, ending today (inclusive). */
export function lastDays(today: string, days: number): { from: string; to: string } {
  return { from: addDays(today, -(days - 1)), to: today };
}

/**
 * The whole calendar month that contains `today`, first day to last day.
 *
 * A month preset means the month, not "the 1st until this morning": on the 3rd,
 * a worker still expects every survey filed in December to count.
 */
export function wholeMonth(today: string): { from: string; to: string } {
  const date = parseIsoDate(today);
  if (!date) return { from: today, to: today };
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  // Day 0 of the next month is the last day of this one, leap years included.
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const prefix = today.slice(0, 7);
  return { from: `${prefix}-01`, to: `${prefix}-${String(last).padStart(2, "0")}` };
}
