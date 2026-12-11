import type { Topic } from "./types";

/** The Topics as every list shows them: by name. */
export function sortedTopics(topics: Topic[]): Topic[] {
  return [...topics].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The active Topic (CONTEXT.md "Topic"), the add forms' default: the one
 * remembered on this device, else the first unarchived one of `topics` (in
 * the order given). Undefined when every Topic is archived.
 */
export function activeOf(topics: Topic[], rememberedId: string): Topic | undefined {
  const live = topics.filter((t) => !t.archived);
  return live.find((t) => t.id === rememberedId) ?? live[0];
}
