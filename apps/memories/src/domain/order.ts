import type { Memory } from "./types";

/** The Memories grid's order: the newest date first, the one kept later first on a shared date. A new array. */
export function newestFirst(memories: readonly Memory[]): Memory[] {
  return [...memories].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

/** Oldest first: by date, then by when the Memory was kept, then by id, so equal dates still have one order. A new array. */
export function oldestFirst(memories: readonly Memory[]): Memory[] {
  return [...memories].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}
