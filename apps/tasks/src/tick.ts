import { finishWithAnotherDay } from "@lifeline/parts";
import type { ItemId } from "./domain/occurrences";
import { correctCompleted, setCompleted } from "./data/repo";

/**
 * Tick an item done, stamped today, and toast with Another day (ADR 0142):
 * the completed day can be put right at once, through `correctCompleted`.
 * Every tick in the Tasks App, its Cards and its palette dialog goes through
 * it; the Peek's Done shows its day in place instead, and a tick from the
 * Calendar, the Today Card or a Project's Board stays a plain one.
 */
export function tickWithAnotherDay(item: { itemId: ItemId; title: string }): Promise<void> {
  return finishWithAnotherDay({
    title: item.title,
    label: `${item.title} done`,
    finish: (today) => setCompleted(item.itemId, today),
    correct: (day) => correctCompleted(item.itemId, day),
  });
}
