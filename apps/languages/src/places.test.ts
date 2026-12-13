import { describe, expect, it } from "vitest";
import { legacyHref, practiceOf, puzzleFrom, puzzleHref, puzzleReturn, practiceQuery, sectionOf, todayHref, topicHref, topicsHref, type PracticeLink } from "./places";

describe("legacyHref: where an old /app/languages link lands", () => {
  it("lands on Today without a tab", () => {
    expect(legacyHref("", "t1")).toBe("/module/languages");
  });

  it("lands each old tab on that section of the last opened Topic", () => {
    expect(legacyHref("?tab=practice", "t1")).toBe("/module/languages/topics/t1");
    expect(legacyHref("?tab=words", "t1")).toBe("/module/languages/topics/t1/kept");
    expect(legacyHref("?tab=decks", "t1")).toBe("/module/languages/topics/t1/decks");
    expect(legacyHref("?tab=puzzles", "t1")).toBe("/module/languages/topics/t1/puzzles");
  });

  it("lands a tab on Today when no Topic was opened", () => {
    expect(legacyHref("?tab=words", undefined)).toBe("/module/languages");
  });

  it("treats a tab it does not know as no tab", () => {
    expect(legacyHref("?tab=settings", "t1")).toBe("/module/languages");
  });

  it("keeps the Puzzle being played", () => {
    expect(legacyHref("?tab=puzzles&puzzle=p9", "t1")).toBe("/module/languages/topics/t1/puzzles?puzzle=p9");
  });

  it("starts a practice of everything on Today", () => {
    expect(legacyHref("?practice=all", "t1")).toBe("/module/languages?practice=all");
    expect(legacyHref("?practice=all", undefined)).toBe("/module/languages?practice=all");
  });

  it("starts any other practice in the last opened Topic", () => {
    expect(legacyHref("?practice=puzzle%3Ap9", "t1")).toBe("/module/languages/topics/t1?practice=puzzle%3Ap9");
    expect(legacyHref("?practice=source%3As1", undefined)).toBe("/module/languages");
  });
});

describe("the places", () => {
  it("name a Topic page by its section, Practice being the page itself", () => {
    expect(topicHref("t1")).toBe("/module/languages/topics/t1");
    expect(topicHref("t1", "kept", { q: "a b" })).toBe("/module/languages/topics/t1/kept?q=a+b");
    expect(topicsHref()).toBe("/module/languages/topics");
  });

  it("read a section from its route segment, Practice for one it does not know", () => {
    expect(sectionOf("decks")).toBe("decks");
    expect(sectionOf(undefined)).toBe("practice");
    expect(sectionOf("words")).toBe("practice");
  });

  it("include a Topic's Settings section", () => {
    expect(sectionOf("settings")).toBe("settings");
    expect(topicHref("t1", "settings")).toBe("/module/languages/topics/t1/settings");
  });
});

describe("a Practice opened by link (?practice=)", () => {
  it("is written into a place's query", () => {
    expect(todayHref(practiceQuery({ kind: "all" }))).toBe("/module/languages?practice=all");
    expect(todayHref(practiceQuery({ kind: "topic", id: "t1" }))).toBe("/module/languages?practice=topic%3At1");
    expect(topicHref("t1", "practice", practiceQuery({ kind: "puzzle", id: "p9" }))).toBe("/module/languages/topics/t1?practice=puzzle%3Ap9");
    expect(topicHref("t1", "practice", practiceQuery({ kind: "source", id: "s1" }))).toBe("/module/languages/topics/t1?practice=source%3As1");
  });

  it("reads back what it wrote", () => {
    const links: PracticeLink[] = [{ kind: "all" }, { kind: "topic", id: "t1" }, { kind: "source", id: "s1" }, { kind: "puzzle", id: "p9" }];
    for (const link of links) expect(practiceOf(practiceQuery(link).practice ?? null)).toEqual(link);
  });

  it("reads as none for no param, one it does not know, or one naming nothing", () => {
    expect(practiceOf(null)).toBeNull();
    expect(practiceOf("deck:d1")).toBeNull();
    expect(practiceOf("topic:")).toBeNull();
  });
});

describe("a Puzzle opened from somewhere (?puzzle=, ?from=)", () => {
  it("carries the place it was opened from, so Close goes back there", () => {
    const href = puzzleHref("t1", "p1", "/module/languages");
    expect(href).toBe("/module/languages/topics/t1/puzzles?puzzle=p1&from=%2Fmodule%2Flanguages");
    expect(puzzleReturn(puzzleFrom(new URLSearchParams(href.split("?")[1])))).toBe("/module/languages");
  });

  it("opens with no place to go back to when opened from nowhere", () => {
    expect(puzzleHref("t1", "p1")).toBe("/module/languages/topics/t1/puzzles?puzzle=p1");
    expect(puzzleReturn(null)).toBeNull();
  });

  it("only goes back to a place of this app, never off it", () => {
    expect(puzzleReturn("/screen/abc?x=1")).toBe("/screen/abc?x=1");
    expect(puzzleReturn("https://example.com")).toBeNull();
    expect(puzzleReturn("//example.com")).toBeNull();
    expect(puzzleReturn("javascript:alert(1)")).toBeNull();
    // Browsers read a backslash as a slash and drop tabs and newlines: each of these resolves off-site.
    expect(puzzleReturn("/\\evil.example")).toBeNull();
    expect(puzzleReturn("/\\t/evil.example")).toBeNull();
    expect(puzzleReturn("/\t/evil.example")).toBeNull();
    expect(puzzleReturn("/\n/evil.example")).toBeNull();
    expect(puzzleReturn("/a/\\b")).toBeNull();
  });

  it("keeps the path, search and hash of a place of the given origin", () => {
    expect(puzzleReturn("/screen/abc?x=1#h", "https://app.test")).toBe("/screen/abc?x=1#h");
  });
});
