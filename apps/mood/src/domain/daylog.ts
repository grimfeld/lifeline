import { addDays, type DayMark, type DaylogItem, type DateStr } from "@lifeline/core";
import { APP_ID, MOOD_HREF, moodLabel, stepOf } from "./types";
import { moodByDate, readLevel } from "./grid";
import type { Mood } from "./types";

/**
 * The Mood App's Daylog fact for one day: the day's Mood, if it has one.
 * This is what keeps mood visible in the daily note now that the note no
 * longer owns the field (ADR 0044). Untimed — a Mood is about the whole day.
 */
export function daylogMood(moods: Mood[], day: DateStr): DaylogItem[] {
  const hit = moods.find((m) => m.title === day);
  const level = readLevel(hit?.level);
  if (!hit || level === null) return [];
  return [
    {
      key: `${APP_ID}/${day}`,
      appId: APP_ID,
      itemId: hit.id,
      kind: "Felt",
      title: moodLabel(level),
      time: null,
      href: MOOD_HREF,
      tags: hit.tags ?? [],
    },
  ];
}

/**
 * The Mood's day marks from `from` to `to` (ADR 0144): each lived date reads
 * as its Mood, in the Mood's colour, or as "Mood" when it has none yet. A day
 * still ahead is left out, since it can't have felt like anything (ADR 0044).
 * What opens a mark is the App's to add (`../daylog.ts`).
 */
export function moodDayMarks(moods: Mood[], from: DateStr, to: DateStr, today: DateStr): Map<DateStr, Omit<DayMark, "open">> {
  const byDate = moodByDate(moods);
  const out = new Map<DateStr, Omit<DayMark, "open">>();
  const last = to < today ? to : today;
  for (let d = from; d <= last; d = addDays(d, 1)) {
    const level = byDate.get(d);
    out.set(d, level ? { label: moodLabel(level), color: stepOf(level).color, order: level } : { label: "Mood" });
  }
  return out;
}
