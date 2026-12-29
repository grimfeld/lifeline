/**
 * The Journal at Month (ADR 0146): the open Day's month as weeks from Monday,
 * each keyed by its ISO week (its review), and what a day's square says to a
 * screen reader. Written means what `written.ts` says; nothing here works it
 * out again.
 */

import { addDays, extractLinks, formatHuman, isImageEmbed, startOfWeek, type DateStr, type SurfaceDayMark } from "@lifeline/core";
import { periodKey } from "./periods";

/** One row of the month: its week's key (`2001-W07`) and its seven days from Monday, `null` where the day is another month's. */
export type MonthWeek = { key: string; days: (DateStr | null)[] };

/** The weeks of `date`'s month, Monday first; days of the months either side are `null`. */
export function monthWeeks(date: DateStr): MonthWeek[] {
  const month = date.slice(0, 7);
  const weeks: MonthWeek[] = [];
  // The first Monday may be the month before's, the others are this month's. Not `<=`: after 9999-12 comes 10000-01, which sorts before it.
  for (let monday = startOfWeek(`${month}-01`); weeks.length === 0 || monday.slice(0, 7) === month; monday = addDays(monday, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    weeks.push({ key: periodKey("week", monday), days: days.map((d) => (d.slice(0, 7) === month ? d : null)) });
  }
  return weeks;
}

/** The Mood App's id: its day marks are the Days' Moods (other Apps' marks are not shown on the month). */
const MOOD_APP = "mood";

/** A day mark that holds a Mood (the Mood App's, with a colour), as its label and colour; none for another App's mark or a date the Mood holds nothing for. */
export function moodOf(mark: SurfaceDayMark | undefined): { label: string; color: string } | undefined {
  return mark?.appId === MOOD_APP && mark.color ? { label: mark.label, color: mark.color } : undefined;
}

/** A Mood's label as the face it opens with and its word: "🙂 Good" is 🙂 and Good. */
export function moodFace(label: string): { face: string; word: string } {
  const face = label.match(/^[^\p{L}\p{N}]+/u)?.[0] ?? "";
  return { face: face.trim(), word: label.slice(face.length) };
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
  if (mood) said.push(`Mood: ${moodFace(mood).word}`);
  if (photo) said.push("with photos");
  return said.join(", ");
}
