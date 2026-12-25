import { describe, expect, it } from "vitest";
import type { PartsMedium } from "./domain";
import { tileStatus, type TileStatusWork } from "./tile";

/** The tile's one status line (#805): what each shelf says, in each medium's words. */

const runOn = (part: string, group: string): PartsMedium => ({ numbering: "runOn", part, parts: `${part.toLowerCase()}s`, group, groups: `${group.toLowerCase()}s`, verb: "Read", act: "Read" });
const BOOK = runOn("Chapter", "Section");
const COMIC = runOn("Issue", "Volume");
const MANGA = runOn("Chapter", "Volume");
const SERIES: PartsMedium = { numbering: "restart", part: "Episode", parts: "episodes", group: "Season", groups: "seasons", verb: "Watched", act: "Watch", abbrev: (g, n) => `S${g}E${n}` };

const READ = { UNSTARTED: "Unread", IN_PROGRESS: "Reading", DONE: "Read", ABANDONED: "Abandoned" };
const WATCH = { UNSTARTED: "Unwatched", IN_PROGRESS: "Watching", DONE: "Watched", ABANDONED: "Abandoned" };
const PLAY = { UNSTARTED: "Unplayed", IN_PROGRESS: "Playing", DONE: "Played", ABANDONED: "Abandoned" };

const TODAY = "2026-12-25";
const work = (fields: Partial<TileStatusWork>): TileStatusWork => ({ engagement: "UNSTARTED", addedOn: "", finishedOn: "", partsTracked: false, ...fields });

describe("in progress", () => {
  it.each([
    ["a book", BOOK, 12, "Next: chapter 12"],
    ["a comic", COMIC, 3, "Next: issue 3"],
    ["a manga", MANGA, 1029, "Next: chapter 1029"],
  ])("%s with its Parts tracked says its next Part", (_, medium, number, text) => {
    expect(tileStatus(work({ engagement: "IN_PROGRESS", partsTracked: true }), { words: READ, medium, next: { group: 0, number }, today: TODAY })).toEqual({ kind: "IN_PROGRESS", text });
  });

  it("a series in Seasons says the next episode by its short name", () => {
    expect(tileStatus(work({ engagement: "IN_PROGRESS", partsTracked: true }), { words: WATCH, medium: SERIES, next: { group: 2, number: 4 }, today: TODAY }).text).toBe("Next: S2E4");
  });

  it("without tracked Parts it says the medium's word for in progress", () => {
    expect(tileStatus(work({ engagement: "IN_PROGRESS" }), { words: READ, medium: BOOK, next: { group: 0, number: 1 }, today: TODAY })).toEqual({ kind: "IN_PROGRESS", text: "Reading" });
    expect(tileStatus(work({ engagement: "IN_PROGRESS" }), { words: WATCH, medium: null, today: TODAY }).text).toBe("Watching");
    expect(tileStatus(work({ engagement: "IN_PROGRESS" }), { words: PLAY, today: TODAY }).text).toBe("Playing");
  });

  it("with every known Part read it says the word, not a next Part", () => {
    expect(tileStatus(work({ engagement: "IN_PROGRESS", partsTracked: true }), { words: READ, medium: BOOK, next: null, today: TODAY }).text).toBe("Reading");
  });
});

describe("done", () => {
  it("says the medium's word and the day, this year without the year", () => {
    expect(tileStatus(work({ engagement: "DONE", finishedOn: "2026-12-05" }), { words: READ, medium: BOOK, today: TODAY })).toEqual({ kind: "DONE", text: "Read 5 Dec" });
    expect(tileStatus(work({ engagement: "DONE", finishedOn: "2026-01-31" }), { words: WATCH, today: TODAY }).text).toBe("Watched 31 Jan");
  });

  it("another year's day carries its year", () => {
    expect(tileStatus(work({ engagement: "DONE", finishedOn: "2024-03-09" }), { words: PLAY, today: TODAY }).text).toBe("Played 9 Mar 2024");
  });

  it("with no day stored, the word alone, even with Parts tracked", () => {
    expect(tileStatus(work({ engagement: "DONE", partsTracked: true }), { words: READ, medium: MANGA, next: null, today: TODAY })).toEqual({ kind: "DONE", text: "Read" });
  });
});

describe("dropped", () => {
  it.each([READ, WATCH, PLAY])("says Dropped, as the Shelf does", (words) => {
    expect(tileStatus(work({ engagement: "ABANDONED", finishedOn: "2026-12-01", partsTracked: true }), { words, medium: COMIC, next: { group: 0, number: 4 }, today: TODAY })).toEqual({ kind: "ABANDONED", text: "Dropped" });
  });
});

describe("not started", () => {
  it("says the day it was added", () => {
    expect(tileStatus(work({ addedOn: "2026-11-03" }), { words: READ, medium: BOOK, today: TODAY })).toEqual({ kind: "UNSTARTED", text: "Added 3 Nov" });
    expect(tileStatus(work({ addedOn: "2025-12-24" }), { words: WATCH, today: TODAY }).text).toBe("Added 24 Dec 2025");
  });

  it("says nothing when no day is stored, nor its next Part when tracked", () => {
    expect(tileStatus(work({ partsTracked: true }), { words: READ, medium: MANGA, next: { group: 0, number: 1 }, today: TODAY })).toEqual({ kind: "UNSTARTED", text: "" });
  });
});

/** The Cinema's and the Discotheque's media (#809): a film has no Parts, a series counts Episodes by Season, an album Tracks by Disc. */
describe("the Cinema and the Discotheque", () => {
  const TRACKS: PartsMedium = { numbering: "restart", part: "Track", parts: "tracks", group: "Disc", groups: "discs", verb: "Heard", act: "Hear" };
  const LISTEN = { UNSTARTED: "Unheard", IN_PROGRESS: "Listening", DONE: "Listened", ABANDONED: "Abandoned" };

  it("a series with no Seasons says its next episode", () => {
    expect(tileStatus(work({ engagement: "IN_PROGRESS", partsTracked: true }), { words: WATCH, medium: SERIES, next: { group: 0, number: 4 }, today: TODAY }).text).toBe("Next: episode 4");
  });

  it("a film, which never has Parts, says Watching, then Watched and its day", () => {
    expect(tileStatus(work({ engagement: "IN_PROGRESS" }), { words: WATCH, medium: null, today: TODAY }).text).toBe("Watching");
    expect(tileStatus(work({ engagement: "DONE", finishedOn: "2026-12-05" }), { words: WATCH, medium: null, today: TODAY }).text).toBe("Watched 5 Dec");
  });

  it("an album says its next track, on its Disc when it has Discs", () => {
    expect(tileStatus(work({ engagement: "IN_PROGRESS", partsTracked: true }), { words: LISTEN, medium: TRACKS, next: { group: 0, number: 7 }, today: TODAY }).text).toBe("Next: track 7");
    expect(tileStatus(work({ engagement: "IN_PROGRESS", partsTracked: true }), { words: LISTEN, medium: TRACKS, next: { group: 2, number: 1 }, today: TODAY }).text).toBe("Next: Disc 2 · Track 1");
  });

  it("an album without tracked Parts says Listening; heard, Listened and its day", () => {
    expect(tileStatus(work({ engagement: "IN_PROGRESS" }), { words: LISTEN, medium: TRACKS, today: TODAY }).text).toBe("Listening");
    expect(tileStatus(work({ engagement: "DONE", finishedOn: "2026-12-05" }), { words: LISTEN, medium: TRACKS, today: TODAY }).text).toBe("Listened 5 Dec");
  });
});

/** The Arcade's games (#813): no Parts, so the line is the Shelf's word or a day. */
describe("the Arcade", () => {
  it.each([
    ["in progress", { engagement: "IN_PROGRESS" }, "Playing"],
    ["done", { engagement: "DONE", finishedOn: "2026-12-05" }, "Played 5 Dec"],
    ["dropped", { engagement: "ABANDONED", finishedOn: "2026-12-05" }, "Dropped"],
    ["not started", { addedOn: "2026-11-03" }, "Added 3 Nov"],
  ] as const)("a game %s", (_, fields, text) => {
    expect(tileStatus(work(fields), { words: PLAY, today: TODAY }).text).toBe(text);
  });
});
