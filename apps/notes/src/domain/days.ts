/**
 * The Journal's Days distance (ADR 0146): the written Days one under the
 * other, newest first, with the open Day in its place even when it is not
 * written. Written means what `written.ts` says; nothing here works it out
 * again. Only a window of the rows is drawn, 14 at a time, so years of Days
 * open fast.
 */

import type { DateStr } from "@lifeline/core";

/** One row of the Days list. Folded quiet days and week lines join this union (#919). */
export type DaysRow = { kind: "day"; date: DateStr; written: boolean };

/** How many rows are drawn at first, and added each time more come into view. */
export const DAYS_PAGE = 14;

/** The rows of the Days list: each written date (from `writtenDates`), and the open one, newest first. */
export function daysRows(written: ReadonlySet<string>, open: DateStr): DaysRow[] {
  const dates = written.has(open) ? [...written] : [...written, open];
  dates.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  return dates.map((date) => ({ kind: "day", date, written: written.has(date) }));
}

/** The rows drawn, `from` (inclusive) to `to` (exclusive). */
export type DaysWindow = { from: number; to: number };

/**
 * The first window: the newest `DAYS_PAGE` rows when the open Day is among them
 * (or isn't listed), else `DAYS_PAGE` rows from the open Day's down. Newer
 * ones than that are drawn on asking (`growWindow`).
 */
export function daysWindow(rows: readonly DaysRow[], open: DateStr): DaysWindow {
  const at = rows.findIndex((r) => r.date === open);
  const from = at < DAYS_PAGE ? 0 : at;
  return { from, to: Math.min(rows.length, from + DAYS_PAGE) };
}

/** `win` grown by `DAYS_PAGE` rows towards older Days or newer ones, within the `length` rows there are. */
export function growWindow(win: DaysWindow, length: number, toward: "older" | "newer"): DaysWindow {
  return toward === "older" ? { from: win.from, to: Math.min(length, win.to + DAYS_PAGE) } : { from: Math.max(0, win.from - DAYS_PAGE), to: win.to };
}
