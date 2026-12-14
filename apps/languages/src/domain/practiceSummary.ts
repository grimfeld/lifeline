import { recallsByPrompt } from "./practice";
import { leechesBy, type Leech } from "./leech";
import { promptsOf } from "./prompts";
import { replay } from "./schedule";
import type { PracticeResult } from "./practiceProgress";
import { todayStr } from "@lifeline/core";
import type { Material, Recall } from "./types";

/** How a Practice ended (#752): its grades, in total and per Topic, the Leeches it met, and when the next Prompts fall due. */
export interface PracticeSummary {
  passed: number;
  failed: number;
  /** Per Topic, in the order its first grade was given. */
  topics: { topicId: string; passed: number; failed: number }[];
  /** Leeches among the Prompts graded in this Practice, most fails first. */
  leeches: Leech[];
  /** The soonest a Prompt falls due after now, with how many fall due on that same day; null when none is scheduled. */
  nextDue: { at: Date; count: number } | null;
}

/**
 * The end summary (#752): a pure function of this Practice's own grades (in
 * memory, never stored) and the Recalls as they stand now, so a Leech is read
 * the way the Topic's list reads it, this Practice's grades included. No
 * score, streak or time (ADR 0106).
 */
export function practiceSummary({ results, items, recalls, now }: { results: readonly PracticeResult[]; items: Material[]; recalls: Recall[]; now: Date }): PracticeSummary {
  const topics = new Map<string, { topicId: string; passed: number; failed: number }>();
  for (const r of results) {
    const t = topics.get(r.topicId) ?? { topicId: r.topicId, passed: 0, failed: 0 };
    if (r.grade === "pass") t.passed += 1;
    else t.failed += 1;
    topics.set(r.topicId, t);
  }
  const met = new Set(results.map((r) => r.key));
  const graded = new Set(results.map((r) => r.itemId));
  const live = items.filter((m) => m.live);
  // The Recalls grouped by Prompt once, for both reads; only the Prompts graded here are checked for Leeches.
  const by = recallsByPrompt(recalls.filter((r) => !r.deleted));
  const found = leechesBy(
    live.filter((m) => graded.has(m.id)),
    by,
  ).filter((l) => met.has(`${l.itemId}|${l.slot}`));
  const ahead = live
    .flatMap(promptsOf)
    .map((p) => replay(by.get(p.key) ?? []).due)
    .filter((d): d is Date => !!d && d.getTime() > now.getTime())
    .sort((a, b) => a.getTime() - b.getTime());
  const first = ahead[0];
  const nextDue = first ? { at: first, count: ahead.filter((d) => todayStr(d) === todayStr(first)).length } : null;
  const all = [...topics.values()];
  return {
    passed: all.reduce((n, t) => n + t.passed, 0),
    failed: all.reduce((n, t) => n + t.failed, 0),
    topics: all,
    leeches: found,
    nextDue,
  };
}
