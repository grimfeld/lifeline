import { normalizeName, type DateStr, type Document, type LinkIndex } from "@lifeline/core";
import { DAILY } from "./types";

export interface MentionRank {
  noteId: string;
  /** Distinct daily notes (dated ≥ since) that link to it. */
  count: number;
  /** Most recent daily-note date mentioning it. */
  last: DateStr;
}

/**
 * Rank notes of a type by how many daily notes dated on/after `since` link
 * to them — "people I've seen" when type = person. Ties break by recency,
 * then by title. Notes with zero recent mentions are omitted.
 */
export function rankMentions(index: LinkIndex, docs: Document[], opts: { type?: string; since: DateStr }): MentionRank[] {
  const out: MentionRank[] = [];
  for (const n of docs) {
    if (opts.type && n.type !== opts.type) continue;
    if (n.type === DAILY) continue;
    const days = new Set<DateStr>();
    for (const b of index.backlinksTo(n.id)) {
      const src = index.byId.get(b.sourceId);
      if (!src || src.type !== DAILY || src.title < opts.since) continue;
      days.add(src.title);
    }
    if (days.size === 0) continue;
    out.push({ noteId: n.id, count: days.size, last: Array.from(days).sort().at(-1)! });
  }
  const title = (id: string) => index.byId.get(id)?.title ?? "";
  return out.sort((a, b) => b.count - a.count || b.last.localeCompare(a.last) || title(a.noteId).localeCompare(title(b.noteId)));
}

export interface Mention {
  noteId: string;
  context: string;
  /** Sort key: the daily date for daily notes, else the note's updatedAt. */
  when: string;
}

/** When a Document said what it says: a Day's own date, any other's last edit. */
function whenOf(src: Document | undefined): string {
  if (!src) return "";
  return src.type === DAILY ? src.title : src.updatedAt.slice(0, 10) || src.createdAt;
}

/** Linked mentions of a note, newest first (daily notes by date, others by last edit). */
export function mentionsOf(index: LinkIndex, noteId: string): Mention[] {
  return index
    .backlinksTo(noteId)
    .map((b) => ({ noteId: b.sourceId, context: b.context, when: whenOf(index.byId.get(b.sourceId)) }))
    .sort((a, b) => b.when.localeCompare(a.when));
}

export interface UnresolvedEntry {
  /** Name as first written in a [[link]]. */
  name: string;
  noteIds: string[];
}

/** By mentions, by name, or by the latest page linking the name. */
export type UnresolvedSort = "count" | "name" | "newest";

/** How each order ranks two names before falling back on the name itself. */
const BY: Record<UnresolvedSort, (a: UnresolvedEntry & { newest: string }, b: UnresolvedEntry & { newest: string }) => number> = {
  count: (a, b) => b.noteIds.length - a.noteIds.length,
  name: () => 0,
  newest: (a, b) => b.newest.localeCompare(a.newest),
};

/**
 * Unresolved link names with the notes mentioning them. The index keys are
 * normalized; the display name is recovered from the first mention's link text.
 */
export function unresolvedEntries(index: LinkIndex, sort: UnresolvedSort = "count"): UnresolvedEntry[] {
  const out: (UnresolvedEntry & { newest: string })[] = [];
  for (const [key, noteIds] of index.unresolved) {
    let name = key;
    const first = noteIds[0];
    if (first) {
      const hit = index.linksFrom(first).find((l) => l.ref.kind === "unresolved" && normalizeName(l.ref.name) === key);
      if (hit && hit.ref.kind === "unresolved") name = hit.ref.name;
    }
    // The latest page linking it, worked out once rather than at every comparison.
    out.push({ name, noteIds, newest: noteIds.map((id) => whenOf(index.byId.get(id))).sort().at(-1) ?? "" });
  }
  const rank = BY[sort];
  return out.sort((a, b) => rank(a, b) || a.name.localeCompare(b.name)).map(({ name, noteIds }) => ({ name, noteIds }));
}

/** Append a plain bullet line to a note body (Quick capture "bullet" prefix). */
export function appendBullet(body: string, text: string): string {
  const line = `- ${text.trim()}`;
  return body.endsWith("\n") || body === "" ? `${body}${line}\n` : `${body}\n${line}\n`;
}
