import { formatHuman, isDateStr, patchDocument, todayStr, type DateStr } from "@lifeline/core";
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

/** The days a streamed medium's work can have corrected (Cinema, Discothèque): no Acquisition. */
export type StreamedWorkDay = Exclude<WorkDay, "acquiredOn">;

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
  if (day && !isDateStr(day)) throw new Error(NOT_A_DAY);
  if (day > today) throw new Error("A day still to come can't be picked.");
}

const NOT_A_DAY = "That isn't a day (YYYY-MM-DD).";

/**
 * `refuseDayToCome` for a day that is always there (a Chore's tick, a Task's
 * completion): "" is refused too, as not a day.
 */
export function refuseDayToComeOrNone(day: DateStr, today: DateStr = todayStr()): void {
  if (!day) throw new Error(NOT_A_DAY);
  refuseDayToCome(day, today);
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

/** Several days changed at once: each set to its day, or cleared with "". */
export type WorkDayChanges = Partial<Record<WorkDay, DateStr>>;

/**
 * The patch that sets and clears several days at once (a Command's call), or
 * a refusal (throw) of the whole change: each day is judged by
 * `correctWorkDay` against the other days as they will stand once the change
 * is made, so Started and Finished can move past where the other stood.
 */
export function correctWorkDays(work: WorkDays, changes: WorkDayChanges, today: DateStr = todayStr()): WorkDayChanges {
  const after = { ...work, ...changes };
  for (const [field, day] of Object.entries(changes) as [WorkDay, DateStr][]) correctWorkDay(after, field, day, today);
  return { ...changes };
}

/**
 * Every App's operation for correcting a day (ADR 0142), what the Work page and
 * the Peek go through: inside the work's patch queue, the day is judged
 * (`correctWorkDay`) against the work as stored now, through the App's
 * `normalize`, then only that day is written. Each correction so reads what
 * the last one wrote, so two in flight never store Finished before Started. A
 * refusal (throw) leaves the stored day as it was; a deleted work is left alone.
 */
export function correctStoredWorkDay<W extends WorkDays>(id: string, normalize: (work: W) => W, field: WorkDay, day: DateStr, today: DateStr = todayStr()): Promise<void> {
  return patchDocument(id, (current) => correctWorkDay(normalize(current as unknown as W), field, day, today));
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

/**
 * `correctStoredWorkDay` for several days at once (a Command's call): judged
 * together (`correctWorkDays`) inside the work's patch queue, on the work as
 * stored now, after `check` (which throws to refuse, say a day that doesn't
 * apply to the work's Shelf). A refusal writes nothing.
 */
export function correctStoredWorkDays<W extends WorkDays>(id: string, normalize: (work: W) => W, changes: WorkDayChanges, check?: (work: W) => void, today: DateStr = todayStr()): Promise<void> {
  return patchDocument(id, (current) => {
    const work = normalize(current as unknown as W);
    check?.(work);
    return correctWorkDays(work, changes, today);
  });
}
