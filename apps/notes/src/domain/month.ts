/**
 * The Journal at Month (ADR 0146): the open Day's month as weeks from Monday,
 * each keyed by its ISO week (its review), and what a day's square says to a
 * screen reader. Written means what `written.ts` says; nothing here works it
 * out again.
 */

import { addDays, clampedDate, extractLinks, formatHuman, isImageEmbed, parts, startOfWeek, type DateStr } from "@lifeline/core";
import { periodKey } from "./periods";

/** One row of the month: its week's key (`2001-W07`) and its seven days from Monday, `null` where the day is another month's. */
export type MonthWeek = { key: string; days: (DateStr | null)[] };

/** The weeks of `date`'s month, Monday first; days of the months either side are `null`. */
export function monthWeeks(date: DateStr): MonthWeek[] {
  const month = date.slice(0, 7);
  const weeks: MonthWeek[] = [];
  for (let monday = startOfWeek(`${month}-01`); monday.slice(0, 7) <= month; monday = addDays(monday, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    weeks.push({ key: periodKey("week", monday), days: days.map((d) => (d.slice(0, 7) === month ? d : null)) });
  }
  return weeks;
}

/** The same day of the month `by` months on, kept to the last day of a shorter month: Alt+←/→ at Month. */
export function monthStep(date: DateStr, by: -1 | 1): DateStr {
  const { y, m, day } = parts(date);
  const idx = y * 12 + (m - 1) + by;
  return clampedDate(Math.floor(idx / 12), (idx % 12) + 1, day);
}

/** Whether a Day's words embed an image: the photo mark on its square. */
export function hasPhoto(body: string | undefined): boolean {
  return !!body && extractLinks(body).some(isImageEmbed);
}

/**
 * A day's name for a screen reader: its date, whether it is written, its Mood
 * (the day mark's label, "🙂 Good", read without its face) and its photos.
 */
export function dayName(date: DateStr, { written, mood, photo }: { written: boolean; mood?: string; photo?: boolean }): string {
  const said = [formatHuman(date), written ? "written" : "not written"];
  if (mood) said.push(`Mood: ${mood.replace(/^[^\p{L}\p{N}]+/u, "")}`);
  if (photo) said.push("with photos");
  return said.join(", ");
}
