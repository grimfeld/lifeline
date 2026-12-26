import { parts as dateParts, type DateStr } from "@lifeline/core";
import { caughtUpOf, isRead, partIndex, partName, posKey, runOf, sectionPos, type Group, type Part, type PartsMedium, type Pos, type RunInput } from "./domain";
import type { Engagement } from "./shelf";

/**
 * A Gallery tile's one status line (#799): where I stand with the work, in its
 * medium's words. In progress it names the next Part when the Parts are
 * tracked ("Next: chapter 12"), else the medium's word ("Reading"); done, the
 * word and the day ("Read 5 Dec"); dropped, "Dropped" as the Shelf says it;
 * not started, the day it was added, or nothing. Pure.
 */

/** What the status line reads off a work. */
export interface TileStatusWork {
  engagement: Engagement;
  addedOn: DateStr;
  finishedOn: DateStr;
  partsTracked?: boolean;
}

export interface TileStatus {
  /** The Shelf it stands on: the tile marks it by more than colour (an icon, dimming). */
  kind: Engagement;
  /** "" = nothing to say. */
  text: string;
}

export interface TileStatusContext {
  /** The medium's words for each Shelf (its registry's `engagement`). */
  words: Record<Engagement, string>;
  /** The medium's Parts, or null / absent for a type that has none. */
  medium?: PartsMedium | null;
  /** The work's next Part, from the Gallery's one shared read of Parts (`useNextParts`). */
  next?: Pos | null;
  today: DateStr;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "5 Dec" this year, "5 Dec 2024" another. */
function shortDay(day: DateStr, today: DateStr): string {
  const { y, m, day: d } = dateParts(day);
  const label = `${d} ${MONTHS[m - 1]}`;
  return y === dateParts(today).y ? label : `${label} ${y}`;
}

/** "chapter 12" (the medium's word, in a sentence), or a restarting work's short name ("S2E4"). */
function nextName(medium: PartsMedium, pos: Pos): string {
  return pos.group > 0 ? partName(medium, pos) : `${medium.part.toLowerCase()} ${pos.number}`;
}

export function tileStatus(work: TileStatusWork, { words, medium, next, today }: TileStatusContext): TileStatus {
  const kind = work.engagement;
  switch (kind) {
    case "IN_PROGRESS":
      return { kind, text: work.partsTracked && medium && next ? `Next: ${nextName(medium, next)}` : words.IN_PROGRESS };
    case "DONE":
      return { kind, text: work.finishedOn ? `${words.DONE} ${shortDay(work.finishedOn, today)}` : words.DONE };
    case "ABANDONED":
      return { kind, text: "Dropped" };
    default:
      return { kind, text: work.addedOn ? `Added ${shortDay(work.addedOn, today)}` : "" };
  }
}

/** Every Part and Group, gathered by work once, so a Gallery of 500 tiles never filters the whole lot per tile. */
export function partsByWork(parts: Part[], groups: Group[]): Map<string, { parts: Part[]; groups: Group[] }> {
  const out = new Map<string, { parts: Part[]; groups: Group[] }>();
  const of = (work: string) => {
    let entry = out.get(work);
    if (!entry) out.set(work, (entry = { parts: [], groups: [] }));
    return entry;
  };
  for (const p of parts) of(p.work).parts.push(p);
  for (const g of groups) of(g.work).groups.push(g);
  return out;
}

/** What a Gallery tile shows of a tracked work's run: its next Part, and (in progress) its strip. From `useTileRuns`. */
export interface TileRun {
  next: Pos | null;
  strip: StripSegment[];
}

/** One stretch of a poster's strip: a Group's Parts (or the whole run), and how many of them are read. */
export interface StripSegment {
  size: number;
  read: number;
}

/**
 * The strip on a work in progress (#809): one stretch per section of the run as
 * far as it is known (a series' Seasons, or its whole run with none), as long as
 * the section and filled as far as it is read. Nothing known, no stretch. Pure.
 */
export function runStrip(input: RunInput): StripSegment[] {
  const caught = caughtUpOf(input.work);
  const idx = partIndex(input.parts);
  const out: StripSegment[] = [];
  for (const s of runOf(input)) {
    if (s.last < s.first) continue;
    let read = 0;
    for (let n = s.first; n <= s.last; n++) {
      const pos = sectionPos(input.medium, s, n);
      if (isRead(pos, caught, idx.get(posKey(pos)))) read++;
    }
    out.push({ size: s.last - s.first + 1, read });
  }
  return out;
}
