import { todayStr } from "@lifeline/core";
import { toast, toastWithAnotherDay } from "@lifeline/ui";
import { completeChore, moveChoreTick } from "./data/repo";
import type { Chore } from "./domain/types";

/**
 * Tick a Chore done today from the Chores App, its Cards, its palette dialog
 * or its Peek, then toast with Another day (ADR 0142): the tick can be put on
 * an earlier day at once, through `moveChoreTick`, which refuses a day the
 * Chore already has a tick on (today's tick stays). Already done today, it
 * says so and records nothing. The Calendar, the Today Card and a Project's
 * board tick through the Chore's Schedulable, with no Another day.
 */
export async function tickWithAnotherDay(chore: Pick<Chore, "id" | "title">): Promise<void> {
  const today = todayStr();
  try {
    if (!(await completeChore(chore.id, today))) {
      toast.info(`${chore.title} was already done today`);
      return;
    }
  } catch (e) {
    toast.error(`${chore.title} couldn't be ticked: ${(e as Error).message}`);
    return;
  }
  toastWithAnotherDay(`${chore.title} done`, {
    title: chore.title,
    day: today,
    correct: (day) => moveChoreTick(chore.id, today, day),
  });
}
