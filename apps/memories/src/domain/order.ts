import type { Memory } from "./types";

/** The Memories grid's order: the newest date first, the one kept later first on a shared date. A new array. */
export function newestFirst(memories: readonly Memory[]): Memory[] {
  return [...memories].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

/** Oldest first: by date, then by when the Memory was kept, then by id, so equal dates still have one order. A new array. */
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
