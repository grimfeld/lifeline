import { todayStr, type DateStr } from "@lifeline/core";
import { caughtUpOf, isCaughtUp, isRead, nextPart, partIndex, partName, posKey, progressOf, runOf, samePos, sectionPos, type Pos, type RunInput } from "./domain";

/**
 * The Stage (CONTEXT.md, ADR 0140): the fixed top of Culture's Now — one work
 * in progress in its Player, its next act, and the strip that switches between
 * everything in progress. Each App hands in its works in this one shape; what
 * the stage says and does is derived here, and owns no rule: the next act is
 * the Parts kit's next Part, the finish the App's own.
 */
export interface StageWork {
  /** The work's Document id. */
  id: string;
  /** The App that owns it: "library", "cinema", "discotheque", "arcade". */
  appId: string;
  /** Its medium, the Document type ("book", "manga", "series", "movie", "music", "game"): which Player draws it. */
  type: string;
  title: string;
  /** Who made it, as its byline reads ("" = nobody known). */
  maker: string;
  /** 0 = not known. */
  year: number;
  startedOn: DateStr;
  coverUrl: string;
  cover: "portrait" | "square";
  /** The App's word for being in progress: "Reading", "Watching", "Listening", "Playing". */
  doing: string;
  /** The medium's finish verb: the main button when there is no next Part. */
  finishVerb: string;
  /** Its run, for a medium with Parts (`work.partsTracked` says whether they are tracked); null for a film or a game. */
  run: RunInput | null;
}

/** What the main button does: read the next Part (exactly the "+1"), or finish the work. */
export type MainAct = { kind: "next"; pos: Pos; label: string } | { kind: "finish"; label: string };

/** Whether the work's Parts are tracked (a tap never starts tracking by itself, ADR 0074). */
export const tracksParts = (w: StageWork): boolean => !!w.run?.work.partsTracked;

/**
 * The main button: the next Part in the medium's act ("Read Chapter 12",
 * "Watch S2E3"); the finish verb once every known Part is read, for a work
 * whose Parts aren't tracked, and for a medium without Parts. `short` names
 * the Part alone ("Chapter 12"), as a Nightstand plank shows it under a book
 * (#808): the same act, so the two can't drift apart.
 */
export function mainActOf(w: StageWork, { short = false }: { short?: boolean } = {}): MainAct {
  const next = w.run && tracksParts(w) ? nextPart(w.run) : null;
  if (w.run && next) {
    const part = partName(w.run.medium, next);
    return { kind: "next", pos: next, label: short ? part : `${w.run.medium.act} ${part}` };
  }
  return { kind: "finish", label: w.finishVerb };
}

/** Finish sits beside the main button while that button reads the next Part (with no Part to read, the main button finishes already). */
export const finishBeside = (w: StageWork): boolean => mainActOf(w).kind === "next";

const count = (n: number) => n.toLocaleString("en");

/** "11 of 18 chapters", or "1,028 chapters" while the run is ongoing; null when there are no tracked Parts to count. */
export function progressLine(w: StageWork): string | null {
  if (!w.run || !tracksParts(w)) return null;
  const { read, total } = progressOf(w.run);
  return total ? `${count(read)} of ${count(total)} ${w.run.medium.parts}` : `${count(read)} ${w.run.medium.parts}`;
}

/** "Reading, since 3 May" (the year only when it isn't this one); the App's word alone without a start day. */
export function sinceLine(w: StageWork, today: DateStr = todayStr()): string {
  if (!w.startedOn) return w.doing;
  const [y, m, d] = w.startedOn.split("-").map(Number) as [number, number, number];
  const sameYear = today.slice(0, 4) === w.startedOn.slice(0, 4);
  const day = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: sameYear ? undefined : "numeric", timeZone: "UTC" });
  return `${w.doing}, since ${day}`;
}

/** The strip's order: every App's works in progress together, latest started first; no start day last; ties by title. */
export function stageOrder<W extends StageWork>(works: W[]): W[] {
  return [...works].sort((a, b) => Number(!a.startedOn) - Number(!b.startedOn) || b.startedOn.localeCompare(a.startedOn) || a.title.localeCompare(b.title));
}

/** The work on the stage: the one chosen while it is still in progress, else the first of the strip (the latest started). */
export function stageCurrent<W extends StageWork>(ordered: W[], chosenId?: string | null): W | null {
  return (chosenId ? ordered.find((w) => w.id === chosenId) : undefined) ?? ordered[0] ?? null;
}

/**
 * Today's artwork as the stage takes it from the Museum: the one the On
 * display Card shows (the same pick), which the stage frames on a wall, and
 * where it hangs.
 */
export interface StageArtwork {
  /** The Artwork's Document id. */
  id: string;
  title: string;
  /** The artist ("" = unknown). */
  maker: string;
  /** Free text, as the Museum keeps it ("c. 1503"; "" = unknown). */
  year: string;
  imageUrl: string;
  /** Where it hangs: "Exhibition · Room". */
  place: string;
}

/** What the stage shows: a work in progress, today's artwork, or nothing at all (the empty stage). */
export type StageShows<W, A = StageArtwork> = { kind: "work"; work: W } | { kind: "artwork"; artwork: A } | { kind: "empty" };

/**
 * What Now opens on: the one last chosen on this device while it is still
 * there (a work in progress, or today's artwork while it still hangs), else
 * the latest started, else today's artwork, else the empty stage.
 */
export function stageShows<W extends StageWork, A extends StageArtwork>(ordered: W[], artwork: A | null, chosenId?: string | null): StageShows<W, A> {
  if (artwork && chosenId === artwork.id) return { kind: "artwork", artwork };
  const work = stageCurrent(ordered, chosenId);
  if (work) return { kind: "work", work };
  return artwork ? { kind: "artwork", artwork } : { kind: "empty" };
}

/** A work waiting to be started, as the empty stage offers it. */
export interface WaitingWork {
  id: string;
  appId: string;
  type: string;
  title: string;
  maker: string;
  coverUrl: string;
  cover: "portrait" | "square";
  addedOn: DateStr;
  /** The day it took a Nightstand slot; "" when it holds none (or its App has no Nightstand). */
  slottedOn: DateStr;
  /** The medium's start verb ("Start"). */
  startVerb: string;
}

/** How many waiting works the empty stage offers. */
export const WAITING_ON_STAGE = 3;

/**
 * The works the empty stage offers: the Nightstand first (the longest slotted
 * leading), then the oldest added across every App, ties by title; three at
 * most. A work with no day added comes last.
 */
export function waitingOnStage<W extends WaitingWork>(works: W[]): W[] {
  const day = (d: DateStr) => d || "9999-99-99";
  return [...works]
    .sort((a, b) => Number(!a.slottedOn) - Number(!b.slottedOn) || day(a.slottedOn).localeCompare(day(b.slottedOn)) || day(a.addedOn).localeCompare(day(b.addedOn)) || a.title.localeCompare(b.title))
    .slice(0, WAITING_ON_STAGE);
}

/** A Part as a Player shows it: where it stands, read (on a day of its own, or by Caught up to), and whether it is the next one. */
export interface PagePart {
  pos: Pos;
  read: boolean;
  /** Read only by Caught up to: pressing it opens its Part dialog, as a tap in the Parts section does. */
  caughtUp: boolean;
  next: boolean;
  /** Its own name ("So What"); "" when it has none. */
  name: string;
}

/** The Parts a Player shows: the next Part (null once every known Part is read) and the Parts around it. */
export interface PlayerParts {
  next: Pos | null;
  parts: PagePart[];
}

/** Which Parts a Player shows: at most `size`, `before` of them ahead of the next; `currentGroup` keeps to the Group the next one is in (the last, once every Part is read). */
export interface PlayerWindow {
  size: number;
  before: number;
  currentGroup?: boolean;
}

/**
 * The Parts a Player shows (ADR 0140), one rule for every Player: a window of
 * `size` around the current one, `before` of them ahead of the next, clamped
 * to the run's ends; on an ongoing run the next Part past what is known closes
 * it. Every run shows a window, so a run past 1,000 Parts shows only the Parts
 * around the current one. No Parts when they aren't tracked.
 */
export function playerParts(w: StageWork, { size, before, currentGroup = false }: PlayerWindow): PlayerParts {
  const run = w.run;
  if (!run || !tracksParts(w)) return { next: null, parts: [] };
  const next = nextPart(run);
  let all: Pos[] = runOf(run).flatMap((s) => Array.from({ length: Math.max(0, s.last - s.first + 1) }, (_, i) => sectionPos(run.medium, s, s.first + i)));
  if (next && !all.some((p) => samePos(p, next))) all.push(next);
  if (currentGroup) {
    const group = (next ?? all[all.length - 1])?.group;
    all = all.filter((p) => p.group === group);
  }
  const at = next ? all.findIndex((p) => samePos(p, next)) : all.length;
  const from = Math.max(0, Math.min(at - before, all.length - size));
  const caught = caughtUpOf(run.work);
  const idx = partIndex(run.parts);
  return {
    next,
    parts: all.slice(from, from + size).map((pos) => {
      const part = idx.get(posKey(pos));
      return { pos, read: isRead(pos, caught, part), caughtUp: isCaughtUp(pos, caught, part), next: !!next && samePos(pos, next), name: part?.name || "" };
    }),
  };
}

/** How many Parts the open book shows at once: a page's worth, however long the run. */
export const PAGE_PARTS = 6;

/** The Parts the book player shows: a page's worth around the current one, two read before the next and the rest after it. */
export const bookPage = (w: StageWork): PlayerParts => playerParts(w, { size: PAGE_PARTS, before: 2 });

/** The most Episodes the screen's strip holds: a long broadcast Season whole (26), however long the run. */
export const SCREEN_PARTS = 26;

/**
 * The Episodes under the screen player: the current Season's (where the next
 * Episode is, or the last Season once every one is watched), whole up to
 * `SCREEN_PARTS`; a longer Season, or a run past 1,000 Episodes with no
 * Seasons, shows only the ones around the current one.
 */
export const screenStrip = (w: StageWork): PlayerParts => playerParts(w, { size: SCREEN_PARTS, before: 2, currentGroup: true });

/** How many Tracks the deck lists beside the record: as many as the open book's page, however long the album. */
export const DECK_TRACKS = 6;

/**
 * The Tracks beside the deck's record: the current Disc's (where the next
 * Track is, or the last Disc once every one is heard), `DECK_TRACKS` of them,
 * two heard before the next and the rest after it; a longer Disc, or a run
 * past 1,000 Tracks, shows only the ones around the next.
 */
export const deckTracks = (w: StageWork): PlayerParts => playerParts(w, { size: DECK_TRACKS, before: 2, currentGroup: true });
