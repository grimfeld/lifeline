import { formatHuman, todayStr, type DateStr } from "@lifeline/core";
import { refuseDayToComeOrNone } from "@lifeline/parts";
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

/** The Chore's tick on `day`, of its ticks (`uniqueCompletions`); throws, naming the day, when it has none. */
export function tickOn(ticks: readonly Completion[], day: DateStr): Completion {
  const tick = ticks.find((c) => c.doneOn === day);
  if (!tick) throw notDoneOn(day);
  return tick;
}

const notDoneOn = (day: DateStr) => new Error(`Not done on ${formatHuman(day)}.`);

/**
 * Whether the Chore's tick on `from` may move to `to` (`days`: the days it
 * was done): throws, naming the day, when `to` is still to come, when the
 * Chore has no tick on `from`, or when it already has one on `to`, which
 * would be a second tick on one day.
 */
export function checkTickMove(days: readonly DateStr[], from: DateStr, to: DateStr, today: DateStr = todayStr()): void {
  refuseDayToComeOrNone(to, today);
  if (!days.includes(from)) throw notDoneOn(from);
  if (to !== from && days.includes(to)) throw new Error(`Already done on ${formatHuman(to)}.`);
}
