/**
 * Written Days (CONTEXT.md "Day"): a Day is written when it has words of its
 * own beyond its Template's headings and empty lines. One holding only its
 * Template — or only its daylog block — is not written, just like a date with
 * no Day, so the untouched today the Journal makes on arrival never counts.
 * Every label and mark that says a Day is written asks `isWrittenDay`.
 */

import { extractBlocks } from "@lifeline/core";
import { isCalendarDay } from "./periods";
import { DAILY } from "./types";

/** The slice of a Document the Journal's date helpers read (here, `nearest`, `paging`, `journalStats`). */
export type DayLike = { type: string; title: string; body?: string };

/** Lines a Template leaves for the user to fill: headings, rules, and list items, tasks and quotes with nothing in them. */
const SCAFFOLD = [/^#{1,6}(\s|$)/, /^(-{3,}|\*{3,}|_{3,})$/, /^\d+[.)]\s*$/, /^[-*+]\s*(\[[ xX]?\]\s*)?$/, /^>\s*$/];

/** Leading frontmatter — but only when every line in it is a property, so a rule opening the user's own writing is never taken for it. */
const FRONTMATTER = /^---\r?\n(?:(?:[\w-]+:.*|[ \t]+-.*|[ \t]*)\r?\n)*?---(?:\r?\n|$)/;

/** `text` without its daylog blocks, however they are fenced. */
function withoutDaylog(text: string): string {
  const kept: string[] = [];
  let pos = 0;
  for (const b of extractBlocks(text)) {
    if (b.lang !== "daylog") continue;
    kept.push(text.slice(pos, b.from));
    pos = b.to;
  }
  return kept.join("") + text.slice(pos);
}

/** A Day's own words: its body without frontmatter, headings, rules, the daylog block and the lines its Template left empty, one space between lines. */
export function ownWords(body: string): string {
  return withoutDaylog(body.replace(FRONTMATTER, ""))
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !SCAFFOLD.some((re) => re.test(l)))
    .join(" ");
}

/** Stands for a removed embed while images are read, so none closes across it. */
const EMBED = "]\0";

/**
 * How many words a Day holds, as the strip under its date says it: its own
 * words (`ownWords`), a link counted as what it shows. Embeds, list, task and
 * quote markers and lone punctuation are not words. Not Writing stats'
 * `wordCount` (journalStats.ts), which counts heading words and drops every
 * ``` fenced block (not ~~~ ones), not only daylog ones.
 */
export function dayWordCount(body: string): number {
  // Each closer is optional and an unclosed match is handed back as it was: a
  // failed scan is then consumed, not retried from every opener inside it, so a
  // line of unclosed brackets stays linear (CodeQL js/polynomial-redos).
  const shown = body
    .replace(/!\[\[[^\]\n]*(\]\])?/g, (m, closed) => (closed ? EMBED : m))
    .replace(/!\[[^\]\n]*(?:\](?:\([^)\n]*(\))?)?)?/g, (m, closed) => (closed ? " " : m))
    .replaceAll(EMBED, " ")
    .replace(/\[\[(?:[^\]|\n]*\|)?([^\]\n]*)(\]\])?/g, (m, label, closed) => (closed ? label : m))
    .replace(/\[([^\]\n]*)(?:\](?:\([^)\n]*(\))?)?)?/g, (m, label, closed) => (closed ? label : m))
    .replace(/^[ \t]*(?:>[ \t]*)*(?:(?:[-*+]|\d+[.)])[ \t]+)?(?:\[[ xX]\][ \t]+)?/gm, "");
  return ownWords(shown)
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Whether a Day is written: it exists and has words of its own. `undefined` (no Day on that date) is not written. */
export function isWrittenDay(day: { body?: string } | undefined): boolean {
  return !!day && ownWords(day.body ?? "") !== "";
}

/** The dates (YYYY-MM-DD) of the written Days among `notes`; other types are ignored. */
export function writtenDates(notes: readonly DayLike[]): Set<string> {
  const out = new Set<string>();
  for (const n of notes) if (n.type === DAILY && isCalendarDay(n.title) && isWrittenDay(n)) out.add(n.title);
  return out;
}
