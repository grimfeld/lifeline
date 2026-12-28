import {
  documentsOf,
  getDocument,
  documentsWhere,
  normalizeTags,
  patchDocument,
  putDocument,
  removeDocument,
  removePlacementsOf,
  todayStr,
  useDocuments,
  type DateStr,
} from "@lifeline/core";
import { useMemo } from "react";
import { refuseDayToComeOrNone } from "@lifeline/parts";
import { checkTickMove, tickOn, uniqueCompletions } from "../domain/completions";
import { anchorAfterMove } from "../domain/schedule";
import { CHORE, COMPLETION, type Chore, type Completion, type Schedule } from "../domain/types";

export function useChores(): Chore[] {
  return useDocuments<Chore>(CHORE);
}

/** Every completion, one per chore per day, read once outside React. */
export async function allCompletions(): Promise<Completion[]> {
  return uniqueCompletions(await documentsOf<Completion>(COMPLETION));
}

/** Every completion, one per chore per day (see `uniqueCompletions`). */
export function useCompletions(): Completion[] {
  const raw = useDocuments<Completion>(COMPLETION);
  return useMemo(() => uniqueCompletions(raw), [raw]);
}

/** Latest completion date per chore — the input to all due computation. */
export function lastDoneMap(completions: Completion[]): Map<string, DateStr> {
  const m = new Map<string, DateStr>();
  for (const c of completions) {
    const cur = m.get(c.choreId);
    if (!cur || c.doneOn > cur) m.set(c.choreId, c.doneOn);
  }
  return m;
}

export async function addChore(input: {
  title: string;
  tags: string[];
  schedule: Schedule;
  anchorDate: DateStr | null;
}): Promise<string> {
  const chore = await putDocument<Chore>({
    type: CHORE,
    title: input.title,
    tags: normalizeTags(input.tags),
    status: "active",
    schedule: input.schedule,
    anchorDate: input.anchorDate,
    createdAt: todayStr(),
  });
  return chore.id;
}

export async function updateChore(chore: Chore): Promise<void> {
  await putDocument<Chore>({ ...chore, tags: normalizeTags(chore.tags) });
}

/**
 * Record that a chore was done on a day. Once per day: a second tick on the
 * same day records nothing and returns false, so a double click, a stale
 * button or two surfaces offering the same chore cannot log it twice. A day
 * still to come is refused (throws, ADR 0142).
 */
export async function completeChore(choreId: string, on: DateStr): Promise<boolean> {
  refuseDayToComeOrNone(on);
  const existing = await documentsWhere<Completion>(COMPLETION, "choreId", choreId);
  if (existing.some((c) => c.doneOn === on)) return false;
  await putDocument<Completion>({
    type: COMPLETION,
    choreId,
    doneOn: on,
    recordedAt: new Date().toISOString(),
  });
  return true;
}

/**
 * Move a Chore's tick from one day to another (ADR 0142): one operation, so
 * the tick's record (when it was recorded) survives. Refused, naming the day,
 * when the new day is still to come, when the Chore has no tick on `from`, or
 * already one on `to` (`checkTickMove`); a refusal changes nothing. The tick
 * that satisfied an interval Chore's anchor, moved before it, brings the
 * anchor with it (`anchorAfterMove`). Returns the Chore.
 */
export async function moveChoreTick(choreId: string, from: DateStr, to: DateStr): Promise<Chore> {
  const chore = await getDocument<Chore>(choreId);
  if (!chore || chore.type !== CHORE) throw new Error("That chore is gone.");
  const raw = await documentsWhere<Completion>(COMPLETION, "choreId", choreId);
  const ticks = uniqueCompletions(raw);
  const days = ticks.map((c) => c.doneOn);
  checkTickMove(days, from, to);
  if (to === from) return chore;
  const anchorDate = anchorAfterMove(chore, days, from, to);
  const tick = tickOn(ticks, from);
  // Each write leaves a state a second try finishes from, should the move stop partway:
  // the same tick told twice on `from` (another device) goes first, the anchor next, the tick's day last.
  for (const twice of raw) if (twice.doneOn === from && twice.id !== tick.id) await removeDocument(twice.id);
  if (anchorDate !== chore.anchorDate) await patchDocument(choreId, { anchorDate });
  await patchDocument(tick.id, { doneOn: to });
  return chore;
}

/** Remove a Chore's tick of one day, handing it back for Undo (`restoreChoreTick`). The anchor stays as it stands. */
export async function removeChoreTick(choreId: string, day: DateStr): Promise<Completion[]> {
  const gone = (await documentsWhere<Completion>(COMPLETION, "choreId", choreId)).filter((c) => c.doneOn === day);
  if (gone.length === 0) throw new Error(`Not done on that day.`);
  for (const c of gone) await removeDocument(c.id);
  return gone;
}

/** Undo `removeChoreTick`: the same tick back, unless the Chore has been ticked on that day since. */
export async function restoreChoreTick(gone: Completion[]): Promise<void> {
  const first = gone[0];
  if (!first) return;
  const live = await documentsWhere<Completion>(COMPLETION, "choreId", first.choreId);
  if (live.some((c) => c.doneOn === first.doneOn)) return;
  for (const c of gone) await putDocument<Completion>({ ...c, deleted: 0 } as Completion);
}

export async function setStatus(
  chore: Chore,
  status: Chore["status"],
): Promise<void> {
  // Resuming an interval chore re-anchors its cycle to today (CONTEXT.md:
  // "on resume, an interval chore becomes due today").
  const anchorDate =
    status === "active" && chore.status === "paused" && chore.schedule.kind === "interval"
      ? todayStr()
      : chore.anchorDate;
  // Only what the operation changes, so a Field edited meanwhile elsewhere is not written back.
  await patchDocument(chore.id, { status, anchorDate });
}

/** A new Schedule for a Chore; its cycle's anchor stays, as when edited in the dialog. */
export async function rescheduleChore(choreId: string, schedule: Schedule): Promise<void> {
  await patchDocument(choreId, { schedule });
}

/** Tombstone — allowed only for chores with zero completions. */
export async function deleteChore(choreId: string): Promise<void> {
  await removeDocument(choreId);
  await removePlacementsOf("chores", choreId);
}

export async function completionCount(choreId: string): Promise<number> {
  return (await documentsWhere<Completion>(COMPLETION, "choreId", choreId)).length;
}

/** Every live chore, outside React. */
export async function allChores(): Promise<Chore[]> {
  return documentsOf<Chore>(CHORE);
}
