import { meetPrompts, type PracticeResult } from "./practiceProgress";

/**
 * One sitting of a Practice (#752), its bookkeeping kept in memory and stored
 * nowhere: the grades given (`results`), the Prompts met, and whether it has
 * ended on its summary. A grade's Recall and an Undo's strike reach the
 * Recalls a moment after they are written; until they are read back the
 * sitting holds its end back (`pending`, `struck`), so it never ends on a
 * queue that is only empty for that moment.
 */
export interface Sitting {
  results: readonly PracticeResult[];
  /** Every Prompt this sitting has met, by key, with its Topic: the strip's total. */
  met: ReadonlyMap<string, string>;
  /** The queue ran out after a grade: the summary shows, and stays until Practise more or Undo. */
  ended: boolean;
  /** The last grade's Recall, until the Recalls hold it: its Prompt is held back from the queue meanwhile. */
  pending: { key: string; id: string } | null;
  /** The Recall Undo struck, until the Recalls no longer hold it. */
  struck: string | null;
}

export type SittingEvent =
  /** A grade, its Recall just written. */
  | { type: "graded"; result: PracticeResult }
  /** Undo: the grade's Recall is struck, and an ended sitting takes the Prompt up again. */
  | { type: "undone"; recallId: string }
  /** Practise more, from the summary: a new sitting. */
  | { type: "more" };

export function startSitting(): Sitting {
  return { results: [], met: new Map(), ended: false, pending: null, struck: null };
}

export function sittingStep(s: Sitting, e: SittingEvent): Sitting {
  switch (e.type) {
    case "graded":
      return { ...s, results: [...s.results, e.result], pending: { key: e.result.key, id: e.result.recallId } };
    case "undone":
      return {
        ...s,
        results: s.results.filter((r) => r.recallId !== e.recallId),
        ended: false,
        pending: s.pending?.id === e.recallId ? null : s.pending,
        struck: e.recallId,
      };
    case "more":
      return startSitting();
  }
}

/**
 * The sitting as the queue and the Recalls now stand: it meets what the queue
 * holds (not once ended, so the strip's total stops there), lets go of a
 * Recall once read back or gone, and ends once the queue has run out after a
 * grade. The same sitting back when nothing changes, so it can sit in state.
 */
export function observeSitting(s: Sitting, queue: readonly { key: string; topicId: string }[], recalls: readonly { id: string }[]): Sitting {
  const met = s.ended ? s.met : meetPrompts(s.met, queue);
  const pending = s.pending && recalls.some((r) => r.id === s.pending!.id) ? null : s.pending;
  const struck = s.struck && !recalls.some((r) => r.id === s.struck) ? null : s.struck;
  const left = queue.some((p) => p.key !== pending?.key);
  const ended = s.ended || (!left && !pending && !struck && s.results.length > 0);
  if (met === s.met && pending === s.pending && struck === s.struck && ended === s.ended) return s;
  return { ...s, met, pending, struck, ended };
}

/**
 * What the Practice shows: a Prompt (`playing`), its summary (`ended`),
 * "nothing to practise" when there was nothing from the start (`empty`), or
 * nothing for the moment a Recall takes to be read back (`waiting`).
 * Keys and grades act only while it is `playing`.
 */
export function sittingView(s: Sitting, hasPrompt: boolean): "playing" | "ended" | "empty" | "waiting" {
  if (s.ended) return "ended";
  if (hasPrompt) return "playing";
  if (!s.results.length && !s.pending && !s.struck) return "empty";
  return "waiting";
}
