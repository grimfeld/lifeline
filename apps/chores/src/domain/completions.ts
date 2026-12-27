import { formatHuman, isDateStr, todayStr, type DateStr } from "@lifeline/core";
import type { Completion } from "./types";

/**
 * A chore is done once per day, whatever the UI recorded. Completion facts
 * are keyed by chore and day; a second tick on the same day is the same
 * fact told twice, not a second event — it would otherwise show twice in
 * the daylog and count twice in the heatmap. The write path refuses the
 * duplicate; this collapses any that already exist (or arrive from another
 * device) so every reader sees one completion per chore per day.
 */
export function uniqueCompletions(completions: Completion[]): Completion[] {
  const seen = new Map<string, Completion>();
  for (const c of completions) {
    const key = `${c.choreId}/${c.doneOn}`;
    const cur = seen.get(key);
    // Keep the earliest record — the one that was actually the tick.
    if (!cur || c.recordedAt < cur.recordedAt || (c.recordedAt === cur.recordedAt && c.id < cur.id)) seen.set(key, c);
  }
  return completions.filter((c) => seen.get(`${c.choreId}/${c.doneOn}`) === c);
}

/** Has this chore been completed on this day? */
export function isDoneOn(completions: Completion[], choreId: string, day: DateStr): boolean {
  return completions.some((c) => c.choreId === choreId && c.doneOn === day);
}

/** One Chore's ticks, newest first: what its Peek lists. */
export function ticksOf(completions: Completion[], choreId: string): Completion[] {
  return completions.filter((c) => c.choreId === choreId).sort((a, b) => b.doneOn.localeCompare(a.doneOn));
}

/**
 * A Chore is never done on a day still to come (ADR 0142): throws on a day
 * after today, and on a value that isn't a `YYYY-MM-DD` day at all. Every
 * completing operation asks it, so every way in refuses alike.
 */
export function refuseDayToCome(day: DateStr, today: DateStr = todayStr()): void {
  if (!isDateStr(day)) throw new Error("That isn't a day (YYYY-MM-DD).");
  if (day > today) throw new Error("A day still to come can't be picked.");
}

/**
 * Whether the Chore's tick on `from` may move to `to` (`days`: the days it
 * was done): throws, naming the day, when `to` is still to come, when the
 * Chore has no tick on `from`, or when it already has one on `to`, which
 * would be a second tick on one day.
 */
export function checkTickMove(days: readonly DateStr[], from: DateStr, to: DateStr, today: DateStr = todayStr()): void {
  refuseDayToCome(to, today);
  if (!days.includes(from)) throw new Error(`Not done on ${formatHuman(from)}.`);
  if (to !== from && days.includes(to)) throw new Error(`Already done on ${formatHuman(to)}.`);
}
