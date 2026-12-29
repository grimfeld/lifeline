/**
 * The Journal's distances (ADR 0146, CONTEXT.md "Distance"): how far out the
 * Journal is read, kept in the address as `z=` beside the open Day's `d=` on
 * `/app/journal`. Page has no `z`. Year has no part yet, so its address reads
 * as Page, as does any `z` this does not know: every existing Journal address
 * opens what it did before.
 */

import type { DateStr } from "@lifeline/core";
import { isCalendarDay } from "./periods";
import { JOURNAL_HREF, journalHref } from "./types";

/** The distances this build reads, in their tabs' order. Year joins with its part of #881. */
export const DISTANCES = ["page", "days", "month"] as const;
export type Distance = (typeof DISTANCES)[number];

/** What a Journal address opens: a distance, and the Day open at it. */
export type JournalAddress = { distance: Distance; date: DateStr };

const isDistance = (z: string | null): z is Distance => (DISTANCES as readonly (string | null)[]).includes(z);

/** Reads `/app/journal`'s search: no `z`, or one it does not know, is Page; no date, or one that is not a calendar day, is today. */
export function readAddress(search: URLSearchParams, today: DateStr): JournalAddress {
  const z = search.get("z");
  const d = search.get("d") ?? "";
  return { distance: isDistance(z) ? z : "page", date: isCalendarDay(d) ? d : today };
}

/** The address of `date` at `distance`; today's date is left out, as `journalHref` leaves it out. */
export function distanceHref(distance: Distance, date: DateStr, today: DateStr): string {
  if (distance === "page") return journalHref(date, today);
  return date === today ? `${JOURNAL_HREF}?z=${distance}` : `${JOURNAL_HREF}?d=${date}&z=${distance}`;
}
