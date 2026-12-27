import { formatHuman, todayStr, type DateStr } from "@lifeline/core";
import { refuseDayToCome } from "@lifeline/parts";
import { isOpenStage, type Project, type Stage } from "./types";

/**
 * The rule for a Project's started and ended days and a Milestone's reached
 * day (ADR 0142): they record when something happened, so they can be
 * corrected afterwards. Correcting one never changes the stage and touches no
 * Task; changing stage still stamps them. Milestones are not compared with
 * their Project's days.
 */

export type ProjectDay = "startedOn" | "endedOn";

/** Days to set on a Project; a day left out stays as it is. */
export type ProjectDayChanges = Partial<Record<ProjectDay, DateStr>>;

/** How the page, the Peek and a refusal name each day. */
export const PROJECT_DAY_LABEL: Record<ProjectDay, string> = { startedOn: "Started", endedOn: "Ended" };

type ProjectDaysShown = { stage: Stage; startedOn: DateStr | null; endedOn: DateStr | null };

/**
 * Whether the Project's page and Peek show the day (empty, it reads "No date"
 * and can be set): Started once it has been anything but Planned, or carries
 * one; Ended on a Done or Dropped Project.
 */
export function projectDayApplies(p: ProjectDaysShown, field: ProjectDay): boolean {
  if (field === "endedOn") return !isOpenStage(p.stage);
  return !!p.startedOn || p.stage !== "planned";
}

/** No day is emptied, and none is one still to come. */
export function refuseUnusableDay(day: DateStr, today: DateStr = todayStr()): void {
  if (!day) throw new Error("This day can't be cleared.");
  refuseDayToCome(day, today);
}

/**
 * The patch that sets the days on the Project, or a refusal (throw) of the
 * whole change: each day must apply to its stage, not be empty or still to
 * come, and the two as they will stand must not end before they start (the
 * same day is fine). An impossible order is refused, naming the other day,
 * never repaired by moving it.
 */
export function correctedProjectDays(p: Project, changes: ProjectDayChanges, today: DateStr = todayStr()): ProjectDayChanges {
  const after = { startedOn: p.startedOn, endedOn: p.endedOn, ...changes };
  for (const [field, day] of Object.entries(changes) as [ProjectDay, DateStr][]) {
    if (!projectDayApplies(p, field)) throw new Error(`This Project hasn't ${field === "endedOn" ? "ended" : "started"}, so it has no ${PROJECT_DAY_LABEL[field]} day.`);
    refuseUnusableDay(day, today);
    if (!after.startedOn || !after.endedOn || after.endedOn >= after.startedOn) continue;
    if (field === "endedOn") throw new Error(`Ended can't be before Started (${formatHuman(after.startedOn)}).`);
    throw new Error(`Started can't be after Ended (${formatHuman(after.endedOn)}).`);
  }
  return { ...changes };
}
