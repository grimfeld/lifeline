import { CALENDAR_FRESH_VIEW, isCalendarView, type CalendarView } from "@lifeline/core";

/**
 * Which view the Calendar opens on (ADR 0063, 0152). It remembers the view it
 * last showed, per place and per device: the general Calendar and a Module's
 * lens (House's) never change each other.
 *
 * A phone that remembered the general Calendar's view before a phone opened
 * on Day forgets it once: the Calendar stores the view on every visit, so
 * without this every phone in use would stay on Upcoming. The marker says the
 * phone has since shown it; from then on it remembers as before.
 */

const rememberKey = (place: string) => `lifeline:calendar-view:${place}`;
/** Set once a phone has shown the general Calendar since phones opened on Day. */
const MIGRATED_KEY = "lifeline:calendar-view:general:phone-opens-on-day";

/** The place's view this phone forgets once: the general Calendar's. */
const forgetsOnce = (place: string, isPhone: boolean) => isPhone && place === "general";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** The view the Calendar last showed on this device, in this place; null on a device that never showed it (or forgets it once). */
export function remembered(place: string, isPhone: boolean): CalendarView | null {
  if (forgetsOnce(place, isPhone) && read(MIGRATED_KEY) === null) return null;
  const v = read(rememberKey(place));
  return isCalendarView(v) ? v : null;
}

/** The view a device that has never shown the Calendar opens on. */
export const freshView = (isPhone: boolean): CalendarView => (isPhone ? CALENDAR_FRESH_VIEW.phone : CALENDAR_FRESH_VIEW.desk);

/**
 * The view the Calendar opens on when its address names none: the one it last
 * showed on this device, else a fresh device's (`CALENDAR_FRESH_VIEW`).
 */
export function openingView(place: string, isPhone: boolean): CalendarView {
  return remembered(place, isPhone) ?? freshView(isPhone);
}

/**
 * The view shown: the one the address names (`asked`), else the opening one,
 * of those this Calendar offers (`views`); else the first it offers.
 */
export function calendarView(asked: string | null, place: string, isPhone: boolean, views: CalendarView[]): CalendarView {
  return [asked, remembered(place, isPhone), freshView(isPhone), views[0]].find(
    (v): v is CalendarView => isCalendarView(v) && views.includes(v),
  )!;
}

/** Remember the view shown, for the next time the address names none. */
export function remember(place: string, view: CalendarView, isPhone: boolean) {
  try {
    localStorage.setItem(rememberKey(place), view);
    if (forgetsOnce(place, isPhone)) localStorage.setItem(MIGRATED_KEY, "1");
  } catch {
    // Private mode or blocked storage: the Calendar just opens on its default next time.
  }
}
