import { addDays, type DateStr } from "../dates";
import type { Document } from "./types";

/** The Day's type: its Documents are titled by their date. */
export const DAY_TYPE = "daily";

/**
 * The Event's type id. Core may not import Apps, so — like `DAY_TYPE` — the one
 * type the Seen family reads is named here. Seen reads only what any dated
 * Document has: a `date` and an optional `endDate` (ADR 0112).
 */
export const EVENT_TYPE = "event";

/**
 * The Exchange's type id (ADR 0131): a call, video call, message, letter or talk in person with
 * People, on a day, owned by the Contacts App. Named beside the Event's for the
 * Talked family, which counts Exchanges as Seen counts Events; Core may not
 * import Contacts. An Exchange's day is its `date`, never a span.
 */
export const EXCHANGE_TYPE = "contacts_exchange";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a value is a YYYY-MM-DD string: the one "is this a date" check. */
export const isDateStr = (v: unknown): v is DateStr => typeof v === "string" && DATE.test(v);

/** A Day's date (its title), when it is a Day titled by one; nothing for any other Document. */
export const dayOf = (src: Document | undefined): DateStr | undefined =>
  src?.type === DAY_TYPE && isDateStr(src.title) ? src.title : undefined;

/** An Event spanning more days than this is not counted past it (a typo's endDate must not spin). */
export const MAX_SPAN = 3660;

/** A field read as a date, when it is one. */
const dateIn = (v: unknown): DateStr | undefined => (isDateStr(v) ? v : undefined);

/**
 * The days an Event is on, first to last (an `endDate` before its `date` is
 * ignored, and an end at 00:00 doesn't cover its day: it only reaches
 * midnight, as `lastDayCovered` says, ADR 0090); nothing for any other
 * Document or an undated Event.
 */
export function eventSpan(src: Document | undefined): { from: DateStr; to: DateStr } | undefined {
  if (src?.type !== EVENT_TYPE) return undefined;
  const from = dateIn(src.date);
  if (!from) return undefined;
  const end = dateIn(src.endDate);
  if (!end || end <= from) return { from, to: from };
  return { from, to: src.end === "00:00" ? addDays(end, -1) : end };
}

/** An Exchange's day (ADR 0131): its `date`; nothing for any other Document or an undated Exchange. */
export const exchangeDay = (src: Document | undefined): DateStr | undefined => (src?.type === EXCHANGE_TYPE ? dateIn(src.date) : undefined);

/**
 * A linking Document's own days (ADR 0117): a Day's date, an Exchange's day,
 * every day of an Event (up to `MAX_SPAN`); undefined for a Document with no
 * date of its own.
 */
export function sourceDays(src: Document | undefined): DateStr[] | undefined {
  const day = dayOf(src) ?? exchangeDay(src);
  if (day) return [day];
  if (src?.type === DAY_TYPE || src?.type === EXCHANGE_TYPE) return undefined;
  const span = eventSpan(src);
  if (!span) return undefined;
  const days: DateStr[] = [];
  for (let d = span.from, i = 0; d <= span.to && i < MAX_SPAN; d = addDays(d, 1), i++) days.push(d);
  return days;
}
