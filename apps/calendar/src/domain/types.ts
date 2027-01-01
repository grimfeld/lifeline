import { EVENTS_PATH, type DateStr, type Document, type TimeStr, type Weekday } from "@lifeline/core";

/**
 * A thing that happens at a fixed time (CONTEXT.md): not work, not
 * completable. Timed from `date` + `start` to `endDate` + `end` ("HH:MM"),
 * on any day (ADR 0090), or all-day spanning [date, endDate] when start is
 * null. A Document of type `event` (ADR 0018).
 */
export interface Event extends Document {
  notes: string;
  /** First (or only) day; a timed Event's start day. */
  date: DateStr;
  /** Timed: the day `end` is on. All-day: the last day, inclusive. null = the same day as `date`. */
  endDate: DateStr | null;
  /** null = all day. */
  start: TimeStr | null;
  end: TimeStr | null;
  /** With: the People who were there (ids), a People field. Absent on an Event made before it. */
  with?: string[];
  /**
   * At (ADR 0128): where it happens, one Place or one Person (their home) —
   * an id, "" for nowhere. Absent on an Event made before it. At on a Person
   * never counts as seeing them; only With and the notes do.
   */
  at?: string;
}

/** Document type id. */
export const EVENT_TYPE = "event";
/** @deprecated old collection name; kept as the type id alias for callers. */
export const EVENTS = EVENT_TYPE;
/** Events, a place of the Calendar's (ADR 0152). */
export const EVENTS_HREF = EVENTS_PATH;

/**
 * A named shape for an Event the user adds again and again — "Standup",
 * "Gym", "Dentist" (ADR 0027). Not itself on any day: quick-adding one
 * creates a real Event with the template's title, notes, Tags and length.
 * A Document of type `event_template`.
 */
export interface EventTemplate extends Document {
  notes: string;
  /** Preferred start when quick-added without a slot ("HH:MM"); null = all day. */
  defaultStart: TimeStr | null;
  /** How long the created Event lasts, in minutes. Ignored when all-day. */
  durationMin: number;
  /** Created as an all-day Event; `defaultStart` and `durationMin` are then unused. */
  allDay: boolean;
}

/**
 * A recurring band of hours the user marks as already taken — sleep, work
 * hours, the school run (ADR 0027). Not an Event: it has no single day and
 * creates no Documents; it paints hour-scaled views behind everything else on
 * every weekday it covers, a guide only — nothing refuses a drop over it. A Document of type `time_blocker`.
 */
export interface TimeBlocker extends Document {
  /**
   * One-off shape (ADR 0029): the single day this band is on — travel, prep.
   * null = the weekly shape, painted by `weekdays`. A dated blocker ignores
   * `weekdays` and may be moved on the Schedule; a weekly one never.
   */
  date: DateStr | null;
  /**
   * One-off shape only (ADR 0090): the day the band ends on, so it may run
   * past midnight and across days ("travelling Mon–Wed"). null = read the old
   * way: on `date`, or the next morning when `end` is at or before `start`.
   * Always null on a weekly blocker.
   */
  endDate?: DateStr | null;
  /** Weekly shape only. Core weekdays (0 = Sunday). Empty = every day. */
  weekdays: Weekday[];
  /** "HH:MM". Weekly: when `end` is at or before `start` the band runs past midnight into the next day. One-off: the end's time on `endDate`. */
  start: TimeStr;
  end: TimeStr;
  /** CSS colour for the band; null = the Calendar App's colour. */
  color: string | null;
  /** Off keeps the definition but stops painting it. */
  active: boolean;
  /**
   * One-off shape only: the Event this blocker is attached to (CONTEXT.md
   * "Attached blocker"), a Link field to an `event`. null/absent = a plain
   * blocker. Read through `attachmentOf`, never alone.
   */
  attachedTo?: string | null;
  /** Which edge of its Event an attached blocker is held to; meaningless when not attached. It never changes once attached. */
  side?: BlockerSide | null;
}

/** An attached blocker stands before its Event (held to its start) or after it (held to its end). */
export type BlockerSide = "before" | "after";

/** Where an attached blocker is attached: its Event, and the edge of it the band is held to. */
export interface Attachment {
  eventId: string;
  side: BlockerSide;
}

/**
 * A named shape for a one-off Time blocker the user drops again and again —
 * "Travel 30", "Prep 15" (ADR 0029): title, length, colour, no day, no rule.
 * It paints nothing by itself. A Document of type `blocker_template`.
 */
export interface BlockerTemplate extends Document {
  /** How long the band lasts, in minutes. */
  durationMin: number;
  /** CSS colour for the bands it makes; null = the Calendar App's colour. */
  color: string | null;
}

export const EVENT_TEMPLATE_TYPE = "event_template";
export const TIME_BLOCKER_TYPE = "time_blocker";
export const BLOCKER_TEMPLATE_TYPE = "blocker_template";
/** Templates and blockers are tabs of the Events screen. */
export const TEMPLATES_HREF = `${EVENTS_HREF}?tab=templates`;
export const BLOCKERS_HREF = `${EVENTS_HREF}?tab=blockers`;
