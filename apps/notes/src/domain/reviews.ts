import { diffDays, type DateStr } from "@lifeline/core";
import { PERIOD_KINDS, daysOf, isPeriodKind, kindOfKey, periodKey, periodLabel, periodRange, shiftPeriod, type PeriodKind } from "./periods";
import { isWrittenDay, ownWords, writtenDates, type DayLike } from "./written";

/**
 * The Journal's Reviews place (ADR 0146): this week, month, quarter and year,
 * then a shelf of the past stretches of one kind, written or not. Pure: it
 * reads the Journal's Documents as `DayLike`s.
 */

/** A past review on the shelf: its words when written, else how many written Days it can draw on. */
export type ShelfReview = { key: string; label: string; written: boolean; words: string; days: number };

/** A current review: its stretch, the days left in it after today, and its words when written. */
export type CurrentReview = { kind: PeriodKind; key: string; label: string; daysLeft: number; written: boolean; words: string };

/** The first day a stretch can be titled from (`kindOfKey`): a Day dated earlier reaches the shelf nowhere. */
const FIRST_DAY: DateStr = "1000-01-01";

/** The reviews of `kind` among `notes`, by title, each read as written (own words beyond its Template's headings) or not. */
function reviewsOf(notes: readonly DayLike[], kind: PeriodKind): (key: string) => { written: boolean; words: string } {
  const words = new Map(notes.flatMap((n) => (n.type === kind ? [[n.title, ownWords(n.body ?? "")] as const] : [])));
  return (key) => ({ written: !!words.get(key), words: words.get(key) ?? "" });
}

/** The titles of the written reviews among `notes`: what every written dot beside a review asks, so none disagrees with Reviews. */
export function writtenReviews(notes: readonly DayLike[]): Set<string> {
  return new Set(notes.flatMap((n) => (isPeriodKind(n.type) && isWrittenDay(n) ? [n.title] : [])));
}

/** This week, month, quarter and year, in that order. */
export function currentReviews(today: DateStr, notes: readonly DayLike[]): CurrentReview[] {
  return PERIOD_KINDS.map((kind) => {
    const key = periodKey(kind, today);
    return { kind, key, label: periodLabel(key), daysLeft: diffDays(today, periodRange(key)!.to), ...reviewsOf(notes, kind)(key) };
  });
}

/**
 * The past stretches of `kind`, newest first: from the one before the current
 * back to the one holding the earliest written Day or the earliest review of
 * that kind, whichever is older. Nothing written and no review: none.
 *
 * Builds `limit` rows at most, and says in `more` whether older ones exist: a
 * mistyped year reaches back tens of thousands of weeks, on every render.
 */
export function reviewShelf(kind: PeriodKind, today: DateStr, notes: readonly DayLike[], limit: number): { rows: ShelfReview[]; more: boolean } {
  const written = [...writtenDates(notes)].filter((d) => d >= FIRST_DAY && d <= today);
  const reviewStarts = notes.flatMap((n) => (n.type === kind && kindOfKey(n.title) === kind ? [periodRange(n.title)?.from].filter((d): d is DateStr => !!d && d <= today) : []));
  const earliest = [...written, ...reviewStarts].sort()[0];
  if (!earliest) return { rows: [], more: false };
  const writtenSet = new Set(written);
  const reviewOf = reviewsOf(notes, kind);
  const rows: ShelfReview[] = [];
  // Back from the last stretch to the one holding `earliest`, or to the last one that can be titled.
  for (let key = shiftPeriod(periodKey(kind, today), -1); (periodRange(key)?.to ?? "") >= earliest; key = shiftPeriod(key, -1)) {
    if (rows.length >= limit) return { rows, more: true };
    rows.push({ key, label: periodLabel(key), ...reviewOf(key), days: daysOf(key).filter((d) => writtenSet.has(d)).length });
  }
  return { rows, more: false };
}
