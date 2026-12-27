import { todayStr, type DateStr } from "@lifeline/core";
import { toastWithAnotherDay } from "@lifeline/ui";

/** What a finish with Another day needs from the App that owns the work. */
export interface FinishWithAnotherDay {
  /** The work's title: the Another day dialog names it. */
  title: string;
  /** The toast's message. */
  label: string;
  /** The App's finish, stamped `today`. */
  finish: (today: DateStr) => unknown;
  /** The App's operation for correcting the Finished day: it throws to refuse one. */
  correct: (day: DateStr) => unknown;
}

/**
 * Finish a work, stamped today, then toast with Another day (ADR 0142): the day
 * can be put right at once, through the App's operation for correcting it.
 * Every finish outside the finish sheet and its stars step goes through it.
 * A refused finish rejects, and shows no toast.
 */
export async function finishWithAnotherDay({ title, label, finish, correct }: FinishWithAnotherDay): Promise<void> {
  const today = todayStr();
  await finish(today);
  toastWithAnotherDay(label, { title, day: today, correct });
}
