import { todayStr, type DateStr } from "@lifeline/core";
import { dueAheadOfHeld, heldPrompts, introducedByTopic, queueOfHeld, recallsOfLive, retention } from "./practice";
import type { Material, Recall, Topic } from "./types";

/** One active Topic's tile on Today. */
export interface TopicTile {
  topic: Topic;
  /** How much it holds in practice: an empty Topic is not "all done". */
  live: number;
  /** Due now. */
  due: number;
  /** New it may still introduce today, under its cap. */
  fresh: number;
  /** New waiting in all, beyond today's cap too. */
  newWaiting: number;
  /** Due counts for today (overdue included) and the six days after, as the Practice section's week ahead. */
  week: { day: DateStr; count: number }[];
  /** Retention's share (CONTEXT.md "Retention"), 0–1; null with nothing to read. */
  retention: number | null;
  /** The day the soonest Prompt not due yet falls due; null for none. */
  nextDay: DateStr | null;
}

/** Today (CONTEXT.md "Practice"): what each active Topic has ready, and the sums the strip shows. */
export interface TodayBoard {
  tiles: TopicTile[];
  due: number;
  fresh: number;
  /** Due and new: the strip's number, the same the practice of everything draws. */
  ready: number;
  /** The Topics with something ready, by name, in the tiles' order. */
  readyTopics: string[];
  /** New waiting across the Topics, beyond today's caps too. */
  newWaiting: number;
  /** The soonest next due day of any Topic; null for none. */
  nextDay: DateStr | null;
}

function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    const list = out.get(k);
    if (list) list.push(x);
    else out.set(k, [x]);
  }
  return out;
}

/**
 * Today's board: per active Topic, in the order given, what is due and new
 * (each Topic held to its own daily new cap, as the practice of everything
 * is), its week ahead, Retention and next due day, and the sums. Paused
 * material and drafts count nowhere.
 */
export function todayBoard(topics: Topic[], material: Material[], recalls: Recall[], now: Date): TodayBoard {
  const introduced = introducedByTopic(recalls, todayStr(now));
  // Each Topic's live material and Recalls, grouped in one pass each, not rescanned per Topic.
  const liveOf = groupBy(material.filter((m) => m.live), (m) => m.topicId);
  const recallsOf = groupBy(recalls, (r) => r.languageId);
  const tiles = topics
    .filter((t) => !t.archived)
    .map((topic): TopicTile => {
      const live = liveOf.get(topic.id) ?? [];
      const own = recallsOf.get(topic.id) ?? [];
      const held = heldPrompts(live, own);
      const q = queueOfHeld(held, introduced, { now, newCap: topic.newCap });
      return {
        topic,
        live: live.length,
        due: q.due,
        fresh: q.newToday,
        newWaiting: q.newWaiting,
        week: dueAheadOfHeld(held, now),
        retention: retention(recallsOfLive(live, own), now)?.share ?? null,
        nextDay: q.nextAt ? todayStr(q.nextAt) : null,
      };
    });
  const sum = (f: (t: TopicTile) => number) => tiles.reduce((s, t) => s + f(t), 0);
  const due = sum((t) => t.due);
  const fresh = sum((t) => t.fresh);
  const next = tiles.map((t) => t.nextDay).filter((d): d is DateStr => d !== null);
  return {
    tiles,
    due,
    fresh,
    ready: due + fresh,
    readyTopics: tiles.filter((t) => t.due + t.fresh > 0).map((t) => t.topic.name),
    newWaiting: sum((t) => t.newWaiting),
    nextDay: next.length ? next.reduce((a, b) => (b < a ? b : a)) : null,
  };
}
