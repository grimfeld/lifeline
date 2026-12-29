import { oldestFirst } from "./order";
import type { Memory } from "./types";

const key = (title: string) => title.trim().toLocaleLowerCase();

/**
 * Which one a Memory is among those with its title (trimmed, whatever the
 * case), counted from 1, oldest first. Null when no other has that title, or
 * the Memory is not among them.
 */
export function sameTitle(memories: readonly Memory[], id: string): { position: number; count: number } | null {
  const memory = memories.find((m) => m.id === id);
  if (!memory) return null;
  const same = oldestFirst(memories.filter((m) => key(m.title) === key(memory.title)));
  if (same.length < 2) return null;
  return { position: same.findIndex((m) => m.id === id) + 1, count: same.length };
}
