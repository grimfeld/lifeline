import { describe, expect, it } from "vitest";
import { legacyHref, sectionOf, topicHref, topicsHref } from "./places";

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
