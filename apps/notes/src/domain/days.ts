/**
 * The Journal's Days distance (ADR 0146): the written Days one under the
 * other, newest first, with the open Day in its place even when it is not
 * written, quiet stretches folded and each week under its line. Written means
 * what `written.ts` says; nothing here works it out again. Only a window of
 * the rows is drawn, 14 Days at a time, so years of Days open fast.
 */

import { addDays, diffDays, type DateStr } from "@lifeline/core";
import { periodKey } from "./periods";

/**
 * One row of the Days list: a Day, a quiet run folded into one line (`from` its
 * oldest day, `to` its newest, `opened` when its days are listed under it), or
 * a week's line, above the first Day listed of that week.
 */
export type DaysRow =
  | { kind: "day"; date: DateStr; written: boolean }
  | { kind: "quiet"; from: DateStr; to: DateStr; count: number; opened: boolean }
  | { kind: "week"; key: string };

/** A stretch of dates, `from` its oldest and `to` its newest: a quiet run that was opened. */
export type DaysRange = { from: DateStr; to: DateStr };

/** How many Days are drawn at first, and added each time more come into view; quiet and week lines come with them. */
export const DAYS_PAGE = 14;

/**
 * The rows of the Days list, newest first: each written date (from
 * `writtenDates`) and the open one. Each run of dates between two of them folds
 * into one quiet line, its days listed under it when `opened` reaches into it
 * (so the halves of an opened run the open Day splits stay open). Nothing is
 * listed past the newest or the oldest of them.
 */
export function daysRows(written: ReadonlySet<string>, open: DateStr, opened: readonly DaysRange[] = []): DaysRow[] {
  const dates = written.has(open) ? [...written] : [...written, open];
  dates.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  const rows: DaysRow[] = [];
  let week = "";
  const addDay = (date: DateStr) => {
    const key = periodKey("week", date);
    if (key !== week) rows.push({ kind: "week", key: (week = key) });
    rows.push({ kind: "day", date, written: written.has(date) });
  };
  dates.forEach((date, i) => {
    const newer = dates[i - 1];
    const count = newer ? diffDays(date, newer) - 1 : 0;
    if (newer && count > 0) {
      const from = addDays(date, 1);
      const to = addDays(newer, -1);
      const isOpen = opened.some((r) => r.from <= to && r.to >= from);
      rows.push({ kind: "quiet", from, to, count, opened: isOpen });
      if (isOpen) for (let d = to; d >= from; d = addDays(d, -1)) addDay(d);
    }
    addDay(date);
  });
  return rows;
}

/** The rows drawn, `from` (inclusive) to `to` (exclusive). */
export type DaysWindow = { from: number; to: number };

/** The row just past the `DAYS_PAGE`th Day from `from` on, or the end. */
function pageEnd(rows: readonly DaysRow[], from: number): number {
  let days = 0;
  for (let i = from; i < rows.length; i++) if (rows[i]!.kind === "day" && ++days === DAYS_PAGE) return i + 1;
  return rows.length;
}

/** The week line at or above row `at`: a window starts with a whole week under its line. */
function weekStart(rows: readonly DaysRow[], at: number): number {
  let i = at;
  while (i > 0 && rows[i]!.kind !== "week") i--;
  return i;
}

/**
 * The first window: the newest `DAYS_PAGE` Days when the open one is among them
 * (or isn't listed), else `DAYS_PAGE` Days from the open one's week down. Newer
 * ones than that are drawn on asking (`growWindow`).
 */
export function daysWindow(rows: readonly DaysRow[], open: DateStr): DaysWindow {
  const at = rows.findIndex((r) => r.kind === "day" && r.date === open);
  const from = at < pageEnd(rows, 0) ? 0 : weekStart(rows, at);
  return { from, to: pageEnd(rows, from) };
}

/** `win` grown by `DAYS_PAGE` Days towards older ones or newer ones, within the rows there are. */
export function growWindow(rows: readonly DaysRow[], win: DaysWindow, toward: "older" | "newer"): DaysWindow {
  if (toward === "older") return { from: win.from, to: pageEnd(rows, win.to) };
  let from = win.from;
  for (let days = 0; from > 0 && days < DAYS_PAGE; ) if (rows[--from]!.kind === "day") days++;
  return { from: weekStart(rows, from), to: win.to };
}

/**
 * `opened` with the quiet run `run` closed: each range reaching into it keeps
 * its parts outside it (none, one or two), so closing one half of an opened
 * run the open Day split leaves the other half open.
 */
export function closeRange(opened: readonly DaysRange[], run: DaysRange): DaysRange[] {
  return opened.flatMap((r) => {
    if (r.from > run.to || r.to < run.from) return [r];
    const kept: DaysRange[] = [];
    if (r.from < run.from) kept.push({ from: r.from, to: addDays(run.from, -1) });
    if (r.to > run.to) kept.push({ from: addDays(run.to, 1), to: r.to });
    return kept;
  });
}
