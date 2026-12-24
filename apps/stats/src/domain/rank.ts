import type { Entry, Stat } from "./types";
import { collectedItems, collectionUniverse, currentStreak, longestStreak, markedDays, metDays, quotaOf } from "./aggregate";

export interface StreakRow {
  stat: Stat;
  entries: Entry[];
  current: number;
  longest: number;
}

/**
 * Boolean Stats and Stats with a Daily quota (ADR 0139), ranked together by
 * current Streak (desc), ties by name. `activeOnly` drops those whose current
 * Streak is 0.
 */
export function rankByStreak(stats: Stat[], byStat: Map<string, Entry[]>, activeOnly = false, now = new Date()): StreakRow[] {
  return stats
    .filter((s) => s.kind === "boolean" || quotaOf(s) > 0)
    .map((stat) => {
      const entries = byStat.get(stat.id) ?? [];
      const days = stat.kind === "boolean" ? markedDays(entries) : metDays(entries, quotaOf(stat), now);
      return { stat, entries, current: currentStreak(days, now), longest: longestStreak(days) };
    })
    .filter((r) => !activeOnly || r.current > 0)
    .sort((a, b) => b.current - a.current || a.stat.title.localeCompare(b.stat.title));
}

export interface CollectionRow {
  stat: Stat;
  entries: Entry[];
  count: number;
  /** 0 when the universe is unknown. */
  universe: number;
  /** 0–100, null when the universe is unknown. */
  percent: number | null;
}

export type CollectionSort = "progress" | "name";

/**
 * Collection stats with their distinct-item count and completion. Sorted by
 * completion % (desc) or name; stats without a universe always sort last
 * (by count desc, then name, under `progress`).
 */
export function sortCollections(stats: Stat[], byStat: Map<string, Entry[]>, sort: CollectionSort = "progress"): CollectionRow[] {
  const rows: CollectionRow[] = stats
    .filter((s) => s.kind === "collection")
    .map((stat) => {
      const entries = byStat.get(stat.id) ?? [];
      const count = collectedItems(entries).length;
      const universe = collectionUniverse(stat);
      const percent = universe > 0 ? Math.min(100, (count / universe) * 100) : null;
      return { stat, entries, count, universe, percent };
    });
  const byName = (a: CollectionRow, b: CollectionRow) => a.stat.title.localeCompare(b.stat.title);
  if (sort === "name") return rows.sort(byName);
  return rows.sort((a, b) => {
    if (a.percent === null && b.percent === null) return b.count - a.count || byName(a, b);
    if (a.percent === null) return 1;
    if (b.percent === null) return -1;
    return b.percent - a.percent || byName(a, b);
  });
}
