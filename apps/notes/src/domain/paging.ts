/**
 * Keyboard paging through the Journal (#213, spec #204): Alt+←/→ steps the
 * open Day by one step of the Journal's distance (ADR 0146: a calendar day at
 * Page and Days, a month at Month, a year at Year) and a period by one of its kind; Alt+Shift+←/→ skips to the
 * nearest written Day, or the nearest period of the kind whose review exists
 * (`nearest.ts`).
 */

import { addDays, parts, stepView, type DateStr } from "@lifeline/core";
import { sameDayInYear } from "./journalStats";
import { isCalendarDay, kindOfKey, shiftPeriod } from "./periods";
import { nearestReview, nearestWrittenDay } from "./nearest";
import type { Distance } from "./distance";
import type { DayLike } from "./written";

/** One page back or forward; `skip` passes over the unwritten ones. */
export type PagingStep = { by: -1 | 1; skip: boolean };

type KeyLike = Pick<KeyboardEvent, "key" | "altKey" | "shiftKey" | "ctrlKey" | "metaKey" | "defaultPrevented">;

/** The step Alt(+Shift)+←/→ asks for, or undefined for any other key (or one something nearer the focus already took). */
export function pagingStep(e: KeyLike): PagingStep | undefined {
  if (e.defaultPrevented || !e.altKey || e.ctrlKey || e.metaKey) return undefined;
  const by = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : undefined;
  return by && { by, skip: e.shiftKey };
}

/** How far Alt+←/→ moves the open Day at each distance. A distance that joins says its step here. */
export const DAY_STEP: Record<Distance, (date: DateStr, by: -1 | 1) => DateStr> = {
  page: addDays,
  days: addDays,
  month: (date, by) => stepView("month", date, by),
  year: (date, by) => sameDayInYear(date, parts(date).y + by),
};

/** What one step is called at each distance, on Previous and Next. */
export const STEP_NAME: Record<Distance, string> = { page: "day", days: "day", month: "month", year: "year" };

/** The Day a step leads to from `date` at `distance`, or undefined when a skip finds no written Day that way. */
export function dayTo(notes: readonly DayLike[], distance: Distance, date: DateStr, step: PagingStep): DateStr | undefined {
  return step.skip ? nearestWrittenDay(notes, date)[step.by < 0 ? "before" : "after"] : DAY_STEP[distance](date, step.by);
}

/**
 * Where a step leads from the page at `key` — a Day's date or a period key —
 * or undefined when nothing lies that way (no written Day or review past it).
 */
export function pageTo(notes: readonly DayLike[], key: string, step: PagingStep, distance: Distance = "page"): string | undefined {
  if (isCalendarDay(key)) return dayTo(notes, distance, key as DateStr, step);
  if (!kindOfKey(key)) return undefined;
  return step.skip ? nearestReview(notes, key)[step.by < 0 ? "before" : "after"] : shiftPeriod(key, step.by);
}
