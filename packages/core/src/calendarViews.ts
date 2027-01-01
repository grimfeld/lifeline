import type { SurfaceItem } from "./contracts/surface";
import type { SurfaceTimedItem } from "./contracts/timed";
import { addDays, clampedDate, daysInMonth, fromParts, parts, startOfWeek, type DateStr } from "./dates";

/**
 * The Calendar's views (ADR 0063): one Surface for time, switched in place.
 * Day, 3 Day and Week are the Schedule (hour-scaled); Month and Upcoming are
 * day-granular.
 */
export type CalendarView = "upcoming" | "day" | "3day" | "week" | "month";

/** Each view's name. */
export const CALENDAR_VIEW_TITLES: Record<CalendarView, string> = {
  upcoming: "Upcoming",
  day: "Day",
  "3day": "3 Day",
  week: "Week",
  month: "Month",
};

export const CALENDAR_VIEWS: { id: CalendarView; title: string }[] = (["upcoming", "day", "3day", "week", "month"] as const).map((id) => ({
  id,
  title: CALENDAR_VIEW_TITLES[id],
}));

export function isCalendarView(v: unknown): v is CalendarView {
  return CALENDAR_VIEWS.some((x) => x.id === v);
}

/**
 * The general Calendar's places (ADR 0152): its five views, then Events, the
 * Calendar App's manager of Events, templates and Time blockers, then its
 * Settings, at the foot. The views differ only by `?view=`; Events and
 * Settings are paths of their own.
 */
export type CalendarPlace = CalendarView | "events" | "settings";

export const CALENDAR_PLACES: { id: CalendarPlace; title: string }[] = [
  ...CALENDAR_VIEWS,
  { id: "events", title: "Events" },
  { id: "settings", title: "Settings" },
];

/** The view a device that has never shown the general Calendar opens on (ADR 0063, 0152). */
export const CALENDAR_FRESH_VIEW: { phone: CalendarView; desk: CalendarView } = { phone: "day", desk: "week" };

/** Events, the Calendar App's screen, shown as a place of the Calendar (ADR 0152). */
export const EVENTS_PATH = "/calendar/events";

/** The Calendar's Settings, the place at the foot of its places (ADR 0152). */
export const CALENDAR_SETTINGS_PATH = "/calendar/settings";

/** Where Events stood before, a full-screen page of its own: it redirects to `EVENTS_PATH`, its `?tab=` kept. */
export const LEGACY_EVENTS_PATH = "/app/events";

/**
 * The place current at an address: the view `?view=` names, else `opening`,
 * the view the Calendar opens on when none is named (so a bare `/calendar`
 * marks the view it shows); Settings and Events on their own paths.
 */
export function calendarPlaceOf(pathname: string, search: string, opening: CalendarView): CalendarPlace {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (path === CALENDAR_SETTINGS_PATH) return "settings";
  if (path === EVENTS_PATH) return "events";
  const asked = new URLSearchParams(search).get("view");
  return isCalendarView(asked) ? asked : opening;
}

/** A place's address; a view's keeps the day in view (`d`), left out when it is today. */
export function calendarPlaceHref(place: CalendarPlace, d?: DateStr): string {
  if (place === "settings") return CALENDAR_SETTINGS_PATH;
  if (place === "events") return EVENTS_PATH;
  return `/calendar?view=${place}${d ? `&d=${d}` : ""}`;
}

/** The views that lay a day out by the hour — together, the Schedule. */
export function isHourView(v: CalendarView): v is "day" | "3day" | "week" {
  return v === "day" || v === "3day" || v === "week";
}

/**
 * The days a view shows for the day in view. 3 Day starts on the day itself,
 * never on a week boundary; Week follows `startOfWeek`; Month is the six-week
 * grid around the day's month. Upcoming has no fixed span (it scrolls), so it
 * answers with the day alone.
 */
export function viewDays(view: CalendarView, anchor: DateStr): DateStr[] {
  switch (view) {
    case "day":
    case "upcoming":
      return [anchor];
    case "3day":
      return [0, 1, 2].map((i) => addDays(anchor, i));
    case "week": {
      const start = startOfWeek(anchor);
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    case "month": {
      const { y, m } = parts(anchor);
      const start = startOfWeek(fromParts(y, m, 1));
      return Array.from({ length: 42 }, (_, i) => addDays(start, i));
    }
  }
}

/**
 * The day in view one page on (`dir` 1) or back (-1). Day by one, 3 Day by
 * three, Week and Upcoming by seven, Month by a month — keeping the day of the
 * month, clamped (31 Jan → 28 Feb), so paging there and back stays close.
 */
export function stepView(view: CalendarView, anchor: DateStr, dir: 1 | -1): DateStr {
  switch (view) {
    case "day":
      return addDays(anchor, dir);
    case "3day":
      return addDays(anchor, 3 * dir);
    case "week":
    case "upcoming":
      return addDays(anchor, 7 * dir);
    case "month": {
      const { y, m, day } = parts(anchor);
      const nm = m + dir;
      const ny = nm < 1 ? y - 1 : nm > 12 ? y + 1 : y;
      const mm = nm < 1 ? 12 : nm > 12 ? 1 : nm;
      return clampedDate(ny, mm, Math.min(day, daysInMonth(ny, mm)));
    }
  }
}

/** One run of Upcoming: a day with something on it, or a stretch of days with nothing. */
export type UpcomingRun = { kind: "day"; date: DateStr } | { kind: "empty"; from: DateStr; to: DateStr };

/**
 * Upcoming's days from `from` to `to`: each day with something on it, and each
 * run of empty days folded into one line so a free week is seen rather than
 * lost. A run ends at the month's end, so every month still gets its heading.
 * `keep` days are always shown in full, empty or not (today, the day in view).
 */
export function upcomingRuns(from: DateStr, to: DateStr, busy: (d: DateStr) => boolean, keep: DateStr[] = []): UpcomingRun[] {
  const out: UpcomingRun[] = [];
  let emptyFrom: DateStr | null = null;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (busy(d) || keep.includes(d)) {
      if (emptyFrom) out.push({ kind: "empty", from: emptyFrom, to: addDays(d, -1) });
      emptyFrom = null;
      out.push({ kind: "day", date: d });
    } else {
      if (emptyFrom && parts(emptyFrom).m !== parts(d).m) {
        out.push({ kind: "empty", from: emptyFrom, to: addDays(d, -1) });
        emptyFrom = null;
      }
      emptyFrom ??= d;
    }
  }
  if (emptyFrom) out.push({ kind: "empty", from: emptyFrom, to });
  return out;
}

/** One Upcoming day's rows, in Upcoming's order (CONTEXT.md — Upcoming). */
export interface UpcomingDayRows {
  allDay: SurfaceTimedItem[];
  /** Timed items and Time blocks together, by start: blocked work is that day's work at its block's time. */
  atTimes: ({ kind: "timed"; item: SurfaceTimedItem; start: string } | { kind: "block"; item: SurfaceItem; start: string })[];
  /** Work with the day but no Time block: listed only on a Module's Calendar (ADR 0151). */
  work: SurfaceItem[];
}

/**
 * What Upcoming lists on `d`. The general Calendar lists only what is
 * scheduled; one scoped to a Module also lists all of that Module's work.
 */
export function upcomingDayRows(d: DateStr, items: SurfaceItem[], timed: SurfaceTimedItem[], moduleScoped: boolean): UpcomingDayRows {
  const onDay = timed.filter((t) => t.date === d);
  // All-day items first, markers (a Deadline) after them.
  const allDay = onDay.filter((t) => !t.start).sort((a, b) => Number(!!a.marker) - Number(!!b.marker));
  const blocks = items.filter((i) => i.displayDate === d && i.start);
  const atTimes = [
    ...onDay.filter((t) => t.start).map((t) => ({ kind: "timed" as const, item: t, start: t.start! })),
    ...blocks.map((b) => ({ kind: "block" as const, item: b, start: b.start! })),
  ].sort((a, b) => a.start.localeCompare(b.start));
  // As the Today feed: an item's own row is left out where a block already says it.
  const blocked = new Set(blocks.map((b) => b.key));
  const work = moduleScoped ? items.filter((i) => i.displayDate === d && !i.start && !blocked.has(i.key)) : [];
  return { allDay, atTimes, work };
}
