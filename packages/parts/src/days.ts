import { formatHuman, isDateStr, todayStr, type DateStr } from "@lifeline/core";
import type { Engagement } from "./shelf";

/**
 * The shared rule for a work's days (ADR 0142), for every shelved medium
 * (Library, Cinema, Discothèque, Arcade). A work's Started, Finished and
 * Acquired days record when something happened, so they can be corrected
 * afterwards, through an operation of the App that owns the work. The days
 * stay guarded (ADR 0019): the App's operation asks this rule, which changes
 * only the one day, never the Shelf, a slot or the Acquisition.
 */

/** A work's days that can be corrected (Acquired only where the medium keeps copies). */
export type WorkDay = "startedOn" | "finishedOn" | "acquiredOn";

/** How History and a refusal name each day. */
export const WORK_DAY_LABEL: Record<WorkDay, string> = { startedOn: "Started", finishedOn: "Finished", acquiredOn: "Acquired" };

/** What the rule reads of a work. */
export interface WorkDays {
  startedOn: DateStr;
  finishedOn: DateStr;
  acquiredOn?: DateStr;
}

/**
 * No day a thing happened is one still to come (ADR 0142): throws on a day
 * after today, and on a value that isn't a `YYYY-MM-DD` day at all. "" passes.
 */
export function refuseDayToCome(day: DateStr, today: DateStr = todayStr()): void {
  if (day && !isDateStr(day)) throw new Error("That isn't a day (YYYY-MM-DD).");
  if (day > today) throw new Error("A day still to come can't be picked.");
}

/**
 * The patch that sets `day` ("" clears it) on the work, or a refusal (throw)
 * whose message names the other day: never after today, Finished never before
 * Started (the same day is fine), an empty other day never compared. An
 * impossible order is refused, never repaired by moving the other day.
 */
export function correctWorkDay(work: WorkDays, field: WorkDay, day: DateStr, today: DateStr = todayStr()): Partial<Record<WorkDay, DateStr>> {
  refuseDayToCome(day, today);
  if (day) {
    if (field === "finishedOn" && work.startedOn && day < work.startedOn) throw new Error(`Finished can't be before Started (${formatHuman(work.startedOn)}).`);
    if (field === "startedOn" && work.finishedOn && day > work.finishedOn) throw new Error(`Started can't be after Finished (${formatHuman(work.finishedOn)}).`);
  }
  return { [field]: day };
}

/** Whether and how I have access to a copy, for the media that keep copies (Library, Arcade). */
export type WorkAcquisition = "WANTED" | "OWNED" | "BORROWED" | "GONE";

/** The Acquisitions that mean a copy came into my hands at some point. */
const HELD: readonly WorkAcquisition[] = ["OWNED", "BORROWED", "GONE"];

/** What History reads of a work to know which days it shows: its days, its Shelf, and its Acquisition where the medium keeps one. */
export interface WorkDaysShown extends WorkDays {
  engagement: Engagement;
  /** Absent for a medium without copies (streamed): it never shows Acquired. */
  acquisition?: WorkAcquisition;
}

/**
 * Whether History shows the day (empty, it reads "No date" and can be set):
 * Started on a work in progress, done or dropped; Finished on a done work;
 * Acquired on a work owned, borrowed or gone. A day the work already carries
 * shows whatever its Shelf.
 */
export function workDayApplies(work: WorkDaysShown, field: WorkDay): boolean {
  if (work[field]) return true;
  if (field === "startedOn") return work.engagement !== "UNSTARTED";
  if (field === "finishedOn") return work.engagement === "DONE";
  return work.acquisition !== undefined && HELD.includes(work.acquisition);
}
