/**
 * The Journal at Year (ADR 0146): twelve small months, each day shaded by its
 * Mood or by its words, one bar per year to jump, and what a month's name
 * says. Written means what `written.ts` says; nothing here works it out again.
 */

import type { DateStr } from "@lifeline/core";
import { periodLabel } from "./periods";
import { dayWordCount, type DayLike } from "./written";

/** What Year shades its days by: their Mood (at first) or their words. */
export type YearShade = "mood" | "words";

/** The fewest words for each shade, one to four; a day with none is not shaded. */
export const WORD_STEPS = [1, 100, 300, 700] as const;

/** A day's shade by its words: 0 for none, then 1 to 4 by `WORD_STEPS`. */
export function wordShade(words: number): 0 | 1 | 2 | 3 | 4 {
  let shade = 0;
  for (const step of WORD_STEPS) if (words >= step) shade++;
  return shade as 0 | 1 | 2 | 3 | 4;
}

/** The words of each written Day of `year` (as its strip says them), by date; `written` is `writtenDates`. */
export function dayWords(notes: readonly DayLike[], written: ReadonlySet<string>, year: number): Map<DateStr, number> {
  const prefix = `${year}-`;
  const out = new Map<DateStr, number>();
  for (const n of notes) if (n.title.startsWith(prefix) && written.has(n.title)) out.set(n.title, dayWordCount(n.body ?? ""));
  return out;
}

/** How many of `written` fall in the stretch keyed by `prefix` (`YYYY` or `YYYY-MM`). */
export function countIn(written: Iterable<string>, prefix: string): number {
  let count = 0;
  for (const d of written) if (d.startsWith(prefix)) count++;
  return count;
}

/** How many Days were written, as a name says it: "no Day written", "1 Day written", "12 Days written". */
export const daysWritten = (n: number): string => `${n === 0 ? "no Day" : n === 1 ? "1 Day" : `${n.toLocaleString()} Days`} written`;

/** Whether a month (`YYYY-MM`) lies after the one holding `today`. */
export const isMonthAhead = (month: string, today: DateStr): boolean => month > today.slice(0, 7);

/** A month's name (`YYYY-MM`): its label and its `count` of Days written, or, holding none, that it lies ahead of today. */
export function monthName(month: string, count: number, today: DateStr): string {
  if (count === 0 && isMonthAhead(month, today)) return `${periodLabel(month)}, ahead`;
  return `${periodLabel(month)}, ${daysWritten(count)}`;
}

/** A year's name on its bar: the year and its `count` of Days written. */
export const yearName = (year: number, count: number): string => `${year}, ${daysWritten(count)}`;

/** How far past the written years and this year a linked open year still gets bars. */
const OPEN_REACH = 10;

/**
 * One bar per year, oldest first, from the earliest written Day's year to this
 * year, each with its written Days. They reach the open year when it lies
 * outside, but only within ten years: a year linked from far off gets none.
 */
export function yearBars(written: ReadonlySet<string>, thisYear: number, openYear: number): { year: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const d of written) {
    const y = Number(d.slice(0, 4));
    counts.set(y, (counts.get(y) ?? 0) + 1);
  }
  const low = Math.min(thisYear, ...counts.keys());
  const high = Math.max(thisYear, ...counts.keys());
  const from = openYear < low && openYear >= low - OPEN_REACH ? openYear : low;
  const to = openYear > high && openYear <= high + OPEN_REACH ? openYear : high;
  return Array.from({ length: to - from + 1 }, (_, i) => ({ year: from + i, count: counts.get(from + i) ?? 0 }));
}

/** Where this device keeps what Year is shaded by. */
const KEY = "lifeline.journal.yearShade";

type Kept = Pick<Storage, "getItem" | "setItem">;

/** What Year is shaded by on this device: Mood until words is chosen, and when the device keeps nothing. */
export function yearShade(storage: Kept): YearShade {
  try {
    return storage.getItem(KEY) === "words" ? "words" : "mood";
  } catch {
    return "mood";
  }
}

/** Keeps Year's shade on this device; a device that refuses keeps nothing. */
export function storeYearShade(storage: Kept, shade: YearShade): void {
  try {
    storage.setItem(KEY, shade);
  } catch {
    // Nothing kept: Year opens shaded by Mood next time.
  }
}
