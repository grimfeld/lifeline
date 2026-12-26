import { describe, expect, it } from "vitest";
import type { Group, Part, PartsHolder, PartsMedium } from "./domain";
import { bookPage, deckTracks, DECK_TRACKS, finishBeside, screenStrip, SCREEN_PARTS, mainActOf, progressLine, sinceLine, stageCurrent, stageOrder, stageShows, waitingOnStage, type StageArtwork, type StageWork, type WaitingWork } from "./stage";

const CHAPTERS: PartsMedium = { numbering: "runOn", part: "Chapter", parts: "chapters", group: "Volume", groups: "volumes", verb: "Read", act: "Read" };
const EPISODES: PartsMedium = { numbering: "restart", part: "Episode", parts: "episodes", group: "Season", groups: "seasons", verb: "Watched", act: "Watch", abbrev: (g, n) => `S${g}E${n}` };
const TRACKS: PartsMedium = { numbering: "restart", part: "Track", parts: "tracks", group: "Disc", groups: "discs", verb: "Heard", act: "Hear" };

const holder = (w: Partial<PartsHolder> = {}): PartsHolder => ({ id: "w", type: "manga", title: "One Piece", tags: [], folder: "", createdAt: "", updatedAt: "", deleted: 0, size: 0, partsTracked: true, ...w });
const read = (number: number, group = 0): Part => ({ id: `p${group}-${number}`, type: "part", title: "", tags: [], folder: "", createdAt: "", updatedAt: "", deleted: 0, work: "w", group, number, name: "", readOn: "2026-12-01", liked: false, rating: 0 });

/** A work on the stage: a manga by default; `run: null` for a medium without Parts. */
function onStage(w: Partial<StageWork> = {}, medium: PartsMedium | null = CHAPTERS, work: Partial<PartsHolder> = {}, parts: Part[] = []): StageWork {
  return {
    id: "w",
    appId: "library",
    type: "manga",
    title: "One Piece",
    maker: "Eiichiro Oda",
    year: 1997,
    startedOn: "2026-11-01",
    coverUrl: "",
    cover: "portrait",
    doing: "Reading",
    finishVerb: "Finish",
    run: medium ? { medium, work: holder(work), parts, groups: [] } : null,
    ...w,
  };
}

describe("the stage's main button", () => {
  it("names the next Part in the medium's own act", () => {
    expect(mainActOf(onStage({}, CHAPTERS, { size: 18, caughtUpPart: 11 }))).toEqual({ kind: "next", pos: { group: 0, number: 12 }, label: "Read Chapter 12" });
    expect(mainActOf(onStage({ type: "series" }, EPISODES, { size: 0 }, [read(1, 2), read(2, 2)]))).toMatchObject({ kind: "next", label: "Watch S2E3" });
    expect(mainActOf(onStage({ type: "music" }, TRACKS, { size: 10 }, [read(1), read(2), read(3)]))).toMatchObject({ kind: "next", label: "Hear Track 4" });
  });

  it("keeps naming the next Part of an ongoing run past what is known", () => {
    expect(mainActOf(onStage({}, CHAPTERS, { size: 0, caughtUpPart: 1028 }))).toMatchObject({ kind: "next", label: "Read Chapter 1029" });
  });

  it("is the finish verb once every known Part is marked", () => {
    expect(mainActOf(onStage({}, CHAPTERS, { size: 18, caughtUpPart: 18 }))).toEqual({ kind: "finish", label: "Finish" });
  });

  it("is the finish verb for a work whose Parts aren't tracked, never a first Part", () => {
    expect(mainActOf(onStage({}, CHAPTERS, { size: 18, partsTracked: false }))).toEqual({ kind: "finish", label: "Finish" });
  });

  it("is the finish verb for a film or a game, which have no Parts", () => {
    expect(mainActOf(onStage({ type: "movie", finishVerb: "Finish" }, null))).toEqual({ kind: "finish", label: "Finish" });
    expect(mainActOf(onStage({ type: "game", finishVerb: "Beat it" }, null))).toEqual({ kind: "finish", label: "Beat it" });
  });
});

describe("the main button on a plank", () => {
  it("names the next Part alone, the act left out, so it fits under a book", () => {
    expect(mainActOf(onStage({}, CHAPTERS, { size: 18, caughtUpPart: 11 }), { short: true })).toEqual({ kind: "next", pos: { group: 0, number: 12 }, label: "Chapter 12" });
    expect(mainActOf(onStage({ type: "series" }, EPISODES, { size: 0 }, [read(1, 2), read(2, 2)]), { short: true })).toMatchObject({ kind: "next", label: "S2E3" });
  });

  it("is the same finish verb as on the stage when there is no Part to read", () => {
    expect(mainActOf(onStage({}, CHAPTERS, { size: 18, caughtUpPart: 18 }), { short: true })).toEqual({ kind: "finish", label: "Finish" });
    expect(mainActOf(onStage({}, CHAPTERS, { size: 18, partsTracked: false }), { short: true })).toEqual({ kind: "finish", label: "Finish" });
  });
});

describe("Finish beside the main button", () => {
  it("sits there while the main button reads the next Part", () => {
    expect(finishBeside(onStage({}, CHAPTERS, { size: 18, caughtUpPart: 3 }))).toBe(true);
  });
  it("is not repeated when the main button already finishes", () => {
    expect(finishBeside(onStage({}, CHAPTERS, { size: 18, caughtUpPart: 18 }))).toBe(false);
    expect(finishBeside(onStage({}, CHAPTERS, { partsTracked: false }))).toBe(false);
    expect(finishBeside(onStage({ type: "movie" }, null))).toBe(false);
  });
});

describe("the stage's lines", () => {
  it("counts the Parts read of a known run, and only those read while it is ongoing", () => {
    expect(progressLine(onStage({}, CHAPTERS, { size: 18, caughtUpPart: 11 }))).toBe("11 of 18 chapters");
    expect(progressLine(onStage({}, CHAPTERS, { size: 0, caughtUpPart: 1028 }))).toBe("1,028 chapters");
    expect(progressLine(onStage({}, CHAPTERS, { size: 1150, caughtUpPart: 1028 }))).toBe("1,028 of 1,150 chapters");
  });
  it("says nothing of progress when Parts aren't tracked, or the medium has none", () => {
    expect(progressLine(onStage({}, CHAPTERS, { size: 18, partsTracked: false }))).toBeNull();
    expect(progressLine(onStage({ type: "game" }, null))).toBeNull();
  });
  it("says since when, in the App's word", () => {
    expect(sinceLine(onStage({ startedOn: "2026-05-03", doing: "Watching" }), "2026-12-25")).toBe("Watching, since 3 May");
    expect(sinceLine(onStage({ startedOn: "2025-11-30", doing: "Reading" }), "2026-12-25")).toBe("Reading, since 30 November 2025");
    expect(sinceLine(onStage({ startedOn: "", doing: "Playing" }), "2026-12-25")).toBe("Playing");
  });
});

describe("the strip's order", () => {
  const w = (id: string, appId: string, startedOn: string, title = id) => onStage({ id, appId, startedOn, title });
  it("lists every App's works in progress together, latest started first", () => {
    const works = [w("book", "library", "2026-10-01"), w("series", "cinema", "2026-12-01"), w("album", "discotheque", "2026-11-15"), w("game", "arcade", "2026-12-20")];
    expect(stageOrder(works).map((x) => x.id)).toEqual(["game", "series", "album", "book"]);
  });
  it("puts a work with no start day last, and breaks ties by title", () => {
    const works = [w("x", "arcade", ""), w("b", "library", "2026-12-01", "Beta"), w("a", "cinema", "2026-12-01", "Alpha")];
    expect(stageOrder(works).map((x) => x.id)).toEqual(["a", "b", "x"]);
  });
});

describe("which work is on the stage", () => {
  const works = stageOrder([onStage({ id: "old", startedOn: "2026-01-01" }), onStage({ id: "new", startedOn: "2026-12-01" })]);
  it("is the latest started, until one is chosen", () => {
    expect(stageCurrent(works)?.id).toBe("new");
    expect(stageCurrent(works, "old")?.id).toBe("old");
  });
  it("falls back to the latest started when the chosen one is no longer in progress", () => {
    expect(stageCurrent(works, "gone")?.id).toBe("new");
  });
  it("is nothing when nothing is in progress", () => {
    expect(stageCurrent([], "old")).toBeNull();
  });
});

describe("what Now opens on", () => {
  const works = stageOrder([onStage({ id: "old", startedOn: "2026-01-01" }), onStage({ id: "new", startedOn: "2026-12-01" })]);
  const art: StageArtwork = { id: "art", title: "The Kiss", maker: "Gustav Klimt", year: "1908", imageUrl: "", place: "Vienna 1900 · Room 1" };

  it("reopens on the work last chosen on this device while it is still in progress", () => {
    expect(stageShows(works, art, "old")).toEqual({ kind: "work", work: works[1] });
  });
  it("opens on the latest started when the chosen work is no longer in progress, or none was chosen", () => {
    expect(stageShows(works, art, "gone")).toEqual({ kind: "work", work: works[0] });
    expect(stageShows(works, art, null)).toEqual({ kind: "work", work: works[0] });
  });
  it("reopens on today's artwork when it was chosen and still hangs", () => {
    expect(stageShows(works, art, "art")).toEqual({ kind: "artwork", artwork: art });
    expect(stageShows(works, null, "art")).toEqual({ kind: "work", work: works[0] });
  });
  it("opens on today's artwork when nothing is in progress", () => {
    expect(stageShows([], art, null)).toEqual({ kind: "artwork", artwork: art });
  });
  it("is empty with nothing in progress and nothing hanging", () => {
    expect(stageShows([], null, "old")).toEqual({ kind: "empty" });
  });
});

describe("the works the empty stage offers", () => {
  const w = (id: string, fields: Partial<WaitingWork> = {}): WaitingWork => ({ id, appId: "library", type: "book", title: id, maker: "", coverUrl: "", cover: "portrait", addedOn: "2026-06-01", slottedOn: "", startVerb: "Start", ...fields });

  it("puts the Nightstand first, the longest slotted leading", () => {
    const works = [w("loose", { addedOn: "2020-01-01" }), w("late", { slottedOn: "2026-12-01" }), w("early", { slottedOn: "2026-11-01" })];
    expect(waitingOnStage(works).map((x) => x.id)).toEqual(["early", "late", "loose"]);
  });
  it("then the oldest added, across every App, ties by title", () => {
    const works = [w("new", { addedOn: "2026-12-01", appId: "cinema" }), w("b", { addedOn: "2025-01-01", appId: "arcade" }), w("a", { addedOn: "2025-01-01" }), w("undated", { addedOn: "" })];
    expect(waitingOnStage(works).map((x) => x.id)).toEqual(["a", "b", "new"]);
  });
  it("offers three at most, and nothing when nothing waits", () => {
    expect(waitingOnStage([w("1"), w("2"), w("3"), w("4")])).toHaveLength(3);
    expect(waitingOnStage([])).toEqual([]);
  });
});

describe("which Parts the book player shows", () => {
  const numbers = (w: StageWork) => bookPage(w).parts.map((p) => p.pos.number);
  const unread = (number: number): Part => ({ ...read(number), readOn: "" });

  it("at the start of a run, the first six, the next one first", () => {
    const page = bookPage(onStage({}, CHAPTERS, { size: 18 }));
    expect(page.next).toEqual({ group: 0, number: 1 });
    expect(numbers(onStage({}, CHAPTERS, { size: 18 }))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("in the middle, two read before the next and three after it", () => {
    const page = bookPage(onStage({}, CHAPTERS, { size: 18, caughtUpPart: 11 }));
    expect(page.next).toEqual({ group: 0, number: 12 });
    expect(page.parts.map((p) => [p.pos.number, p.read, p.next])).toEqual([
      [10, true, false],
      [11, true, false],
      [12, false, true],
      [13, false, false],
      [14, false, false],
      [15, false, false],
    ]);
  });

  it("near the end, the last six; once every Part is read, the last six with no next", () => {
    expect(numbers(onStage({}, CHAPTERS, { size: 18, caughtUpPart: 16 }))).toEqual([13, 14, 15, 16, 17, 18]);
    const done = bookPage(onStage({}, CHAPTERS, { size: 18, caughtUpPart: 18 }));
    expect(done.next).toBeNull();
    expect(done.parts.map((p) => p.pos.number)).toEqual([13, 14, 15, 16, 17, 18]);
    expect(done.parts.every((p) => p.read)).toBe(true);
  });

  it("on an ongoing run, the next Part past what is known ends the page", () => {
    const page = bookPage(onStage({}, CHAPTERS, { size: 0, caughtUpPart: 54 }, [read(55)]));
    expect(page.next).toEqual({ group: 0, number: 56 });
    expect(page.parts.map((p) => p.pos.number)).toEqual([51, 52, 53, 54, 55, 56]);
    expect(bookPage(onStage({}, CHAPTERS, { size: 0 })).parts.map((p) => p.pos.number)).toEqual([1]);
  });

  it("past 1,000 Parts, only the ones around the current one", () => {
    expect(numbers(onStage({}, CHAPTERS, { size: 1150, caughtUpPart: 1028 }))).toEqual([1027, 1028, 1029, 1030, 1031, 1032]);
  });

  it("tells a Part read on a day of its own from one covered by Caught up to", () => {
    const page = bookPage(onStage({}, CHAPTERS, { size: 18, caughtUpPart: 3 }, [read(4), unread(5)]));
    expect(page.parts.slice(0, 3).map((p) => [p.pos.number, p.read, p.caughtUp])).toEqual([
      [3, true, true],
      [4, true, false],
      [5, false, false],
    ]);
  });

  it("shows no Parts when they aren't tracked, or the medium has none", () => {
    expect(bookPage(onStage({}, CHAPTERS, { size: 18, partsTracked: false }))).toEqual({ next: null, parts: [] });
    expect(bookPage(onStage({ type: "game" }, null))).toEqual({ next: null, parts: [] });
  });
});

describe("which Episodes the screen player shows", () => {
  const strip = (work: Partial<PartsHolder>, parts: Part[] = [], groups: Group[] = []) => screenStrip({ ...onStage({ type: "series" }, EPISODES, work, parts), run: { medium: EPISODES, work: holder(work), parts, groups } });
  const season = (number: number, size: number): Group => ({ id: `g${number}`, type: "group", title: "", tags: [], folder: "", createdAt: "", updatedAt: "", deleted: 0, work: "w", number, name: "", firstPart: 0, size, liked: false, rating: 0 });
  const at = (s: ReturnType<typeof screenStrip>) => s.parts.map((p) => `${p.pos.group}:${p.pos.number}${p.read ? "+" : ""}${p.next ? "<" : ""}`);

  it("at the start of a Season, all of its Episodes, the first one next", () => {
    expect(at(strip({}, [], [season(1, 8)]))).toEqual(["1:1<", "1:2", "1:3", "1:4", "1:5", "1:6", "1:7", "1:8"]);
  });

  it("in the middle and at the end of a Season, still the whole Season", () => {
    expect(at(strip({ caughtUpGroup: 1, caughtUpPart: 4 }, [], [season(1, 6)]))).toEqual(["1:1+", "1:2+", "1:3+", "1:4+", "1:5<", "1:6"]);
    expect(at(strip({ caughtUpGroup: 1, caughtUpPart: 5 }, [], [season(1, 6)]))).toEqual(["1:1+", "1:2+", "1:3+", "1:4+", "1:5+", "1:6<"]);
  });

  it("with several Seasons, the current one: where the next Episode is, or the last once every one is watched", () => {
    const s = strip({ caughtUpGroup: 2, caughtUpPart: 2 }, [], [season(1, 3), season(2, 4), season(3, 3)]);
    expect(s.next).toEqual({ group: 2, number: 3 });
    expect(at(s)).toEqual(["2:1+", "2:2+", "2:3<", "2:4"]);
    const done = strip({ size: 10, caughtUpGroup: 3, caughtUpPart: 3 }, [], [season(1, 3), season(2, 4), season(3, 3)]);
    expect(done.next).toBeNull();
    expect(at(done)).toEqual(["3:1+", "3:2+", "3:3+"]);
  });

  it("on an ongoing Season, the next Episode past what is known ends the strip; a new Season starts with its first", () => {
    expect(at(strip({}, [read(1, 2), read(2, 2)]))).toEqual(["2:1+", "2:2+", "2:3<"]);
    expect(at(strip({ caughtUpGroup: 1, caughtUpPart: 3 }, [], [season(1, 3)]))).toEqual(["2:1<"]);
  });

  it("past 1,000 Episodes, only the ones around the current one", () => {
    const s = strip({ size: 1100, caughtUpPart: 1028 });
    expect(s.parts).toHaveLength(SCREEN_PARTS);
    expect(s.parts[0]?.pos).toEqual({ group: 0, number: 1027 });
    expect(s.parts.find((p) => p.next)?.pos).toEqual({ group: 0, number: 1029 });
  });

  it("tells an Episode watched on a day of its own from one covered by Caught up to", () => {
    expect(strip({ caughtUpGroup: 1, caughtUpPart: 2 }, [read(3, 1)], [season(1, 4)]).parts.map((p) => [p.pos.number, p.read, p.caughtUp])).toEqual([
      [1, true, true],
      [2, true, true],
      [3, true, false],
      [4, false, false],
    ]);
  });

  it("shows no Episodes when none are tracked, nor for a film", () => {
    expect(strip({ partsTracked: false }, [], [season(1, 8)])).toEqual({ next: null, parts: [] });
    expect(screenStrip(onStage({ type: "movie" }, null))).toEqual({ next: null, parts: [] });
  });
});

describe("which Tracks the deck shows", () => {
  const disc = (number: number, size: number): Group => ({ id: `g${number}`, type: "group", title: "", tags: [], folder: "", createdAt: "", updatedAt: "", deleted: 0, work: "w", number, name: "", firstPart: 0, size, liked: false, rating: 0 });
  const tracks = (work: Partial<PartsHolder>, parts: Part[] = [], groups: Group[] = []) => deckTracks({ ...onStage({ type: "music" }, TRACKS, work, parts), run: { medium: TRACKS, work: holder(work), parts, groups } });
  const at = (s: ReturnType<typeof deckTracks>) => s.parts.map((p) => `${p.pos.group}:${p.pos.number}${p.read ? "+" : ""}${p.next ? "<" : ""}`);

  it("at the start of an album, its first Tracks, the first one next", () => {
    expect(at(tracks({ size: 10 }))).toEqual(["0:1<", "0:2", "0:3", "0:4", "0:5", "0:6"]);
  });

  it("in the middle, two heard before the next and the rest after it; at the end, the last ones", () => {
    expect(at(tracks({ size: 12, caughtUpPart: 6 }))).toEqual(["0:5+", "0:6+", "0:7<", "0:8", "0:9", "0:10"]);
    expect(at(tracks({ size: 12, caughtUpPart: 11 }))).toEqual(["0:7+", "0:8+", "0:9+", "0:10+", "0:11+", "0:12<"]);
    const done = tracks({ size: 12, caughtUpPart: 12 });
    expect(done.next).toBeNull();
    expect(at(done)).toEqual(["0:7+", "0:8+", "0:9+", "0:10+", "0:11+", "0:12+"]);
  });

  it("with several Discs, the Disc of the next Track, or the last once every one is heard", () => {
    expect(at(tracks({ caughtUpGroup: 2, caughtUpPart: 1 }, [], [disc(1, 9), disc(2, 4), disc(3, 5)]))).toEqual(["2:1+", "2:2<", "2:3", "2:4"]);
    expect(at(tracks({ size: 18, caughtUpGroup: 3, caughtUpPart: 5 }, [], [disc(1, 9), disc(2, 4), disc(3, 5)]))).toEqual(["3:1+", "3:2+", "3:3+", "3:4+", "3:5+"]);
  });

  it("on an album whose length isn't known, the next Track past what is heard ends the list", () => {
    expect(at(tracks({ size: 0 }, [read(1), read(2), read(3)]))).toEqual(["0:1+", "0:2+", "0:3+", "0:4<"]);
  });

  it("past 1,000 Tracks, only the ones around the next", () => {
    const s = tracks({ size: 1100, caughtUpPart: 1028 });
    expect(s.parts).toHaveLength(DECK_TRACKS);
    expect(s.parts.map((p) => p.pos.number)).toEqual([1027, 1028, 1029, 1030, 1031, 1032]);
  });

  it("tells a Track heard on a day of its own from one covered by Caught up to", () => {
    expect(tracks({ size: 4, caughtUpPart: 1 }, [read(2)]).parts.map((p) => [p.pos.number, p.read, p.caughtUp])).toEqual([
      [1, true, true],
      [2, true, false],
      [3, false, false],
      [4, false, false],
    ]);
  });

  it("shows no Tracks when none are tracked", () => {
    expect(tracks({ size: 10, partsTracked: false })).toEqual({ next: null, parts: [] });
  });
});
