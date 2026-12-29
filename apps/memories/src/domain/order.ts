import type { Memory } from "./types";

/**
 * Newest first by date, for the grid: `oldestFirst` turned round, so the grid
 * and a Memory's foot always agree. A new array.
 */
export function newestFirst(memories: readonly Memory[]): Memory[] {
  return oldestFirst(memories).reverse();
}

/** Oldest first: by date, then by the day the Memory was kept (all `createdAt` holds), then by id, so equal dates still have one order. A new array. */
export function oldestFirst(memories: readonly Memory[]): Memory[] {
  return [...memories].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

/** The Memory before and after one by date (`oldestFirst`), for its page's foot; at either end, or for a Memory not listed, none. */
export function beside(memories: readonly Memory[], id: string): { before?: Memory; after?: Memory } {
  const list = oldestFirst(memories);
  const at = list.findIndex((m) => m.id === id);
  if (at < 0) return { before: undefined, after: undefined };
  return { before: list[at - 1], after: list[at + 1] };
}
