import type { Grade } from "./types";

/**
 * One grade given in this Practice: the Recall it wrote, with its Prompt and
 * Topic. Kept in memory for the sitting only, never stored (#752): what the
 * focus strip counts, and what the end summary is drawn from. Undo takes the
 * struck Recall's entry back out.
 */
export interface PracticeResult {
  /** The Prompt's key, `${itemId}|${slot}`. */
  key: string;
  itemId: string;
  topicId: string;
  grade: Grade;
  /** The Recall this grade wrote. */
  recallId: string;
}

/** How far this Practice has got: overall and per Topic, Prompts done of those met, and its grades so far. */
export interface PracticeProgress {
  done: number;
  total: number;
  passed: number;
  failed: number;
  /** Per Topic, in the order its first Prompt was met. */
  topics: { topicId: string; done: number; total: number }[];
}

/**
 * The Prompts this Practice has met, by key, with their Topic: what its queue
 * held at the start and anything that joined it since (a Prompt that fell due
 * mid-sitting). The same map back when nothing is new, so it can sit in state.
 */
export function meetPrompts(met: ReadonlyMap<string, string>, queue: readonly { key: string; topicId: string }[]): ReadonlyMap<string, string> {
  const fresh = queue.filter((p) => !met.has(p.key));
  if (!fresh.length) return met;
  const next = new Map(met);
  for (const p of fresh) next.set(p.key, p.topicId);
  return next;
}

/**
 * The focus strip's numbers (#752): a Prompt is done once graded in this
 * Practice, however often it came back failed; every grade counts as passed
 * or failed. The total is every Prompt met, and any graded one besides, so
 * done never passes it.
 */
export function practiceProgress(met: ReadonlyMap<string, string>, results: readonly PracticeResult[]): PracticeProgress {
  const all = new Map(met);
  for (const r of results) if (!all.has(r.key)) all.set(r.key, r.topicId);
  const graded = new Set(results.map((r) => r.key));
  const topics = new Map<string, { topicId: string; done: number; total: number }>();
  for (const [key, topicId] of all) {
    const t = topics.get(topicId) ?? { topicId, done: 0, total: 0 };
    t.total += 1;
    if (graded.has(key)) t.done += 1;
    topics.set(topicId, t);
  }
  const passed = results.filter((r) => r.grade === "pass").length;
  return { done: graded.size, total: all.size, passed, failed: results.length - passed, topics: [...topics.values()] };
}
