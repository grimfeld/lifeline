import { beforeAll, describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
import { matchPath } from "react-router";
import { screenRoute, type AppManifest } from "@lifeline/core";

/**
 * The Journal's places (ADR 0146): Write, Reviews, Memories, Types (Templates
 * until it becomes Types' tab), and every address the Journal ever had still
 * opens one of its screens.
 */
let JOURNAL_PLACES: typeof import("./JournalModule").JOURNAL_PLACES;
let APPS: AppManifest[] = [];

beforeAll(async () => {
  const { window } = new JSDOM("<!doctype html>", { url: "http://localhost/" });
  for (const name of ["window", "document", "navigator", "HTMLElement", "Element"] as const) vi.stubGlobal(name, name === "window" ? window : window[name]);
  ({ APPS } = await import("../../apps"));
  ({ JOURNAL_PLACES } = await import("./JournalModule"));
}, 180_000);

const screens = () => APPS.filter((a) => a.module === "journal").flatMap((a) => a.screens);
/** The id of the Journal screen an address opens, or undefined. */
const screenAt = (path: string) => screens().find((s) => matchPath(screenRoute(s), path))?.id;

describe("the Journal's places", () => {
  it("are Write, Reviews, Memories, Types and Templates, in that order", () => {
    expect(JOURNAL_PLACES.map((p) => p.title)).toEqual(["Write", "Reviews", "Memories", "Types", "Templates"]);
  });

  it("open today's Day, Reviews, Memories, Types and Templates", () => {
    expect(JOURNAL_PLACES.map((p) => p.screen)).toEqual(["notes.journal", "notes.reviews", "memories.memories", "notes.types", "notes.templates"]);
    expect(screens().find((s) => s.id === "notes.reviews")?.path).toBe("journal/p");
  });

  it("keep Reviews the current place on a review's own page", () => {
    expect(JOURNAL_PLACES.filter((p) => p.nested).map((p) => p.key)).toEqual(["reviews"]);
  });

  it("keep every old address opening a screen: the current reviews, a past one, the old Collections", () => {
    expect(screenAt("/app/journal")).toBe("notes.journal");
    expect(screenAt("/app/journal/p")).toBe("notes.reviews");
    for (const kind of ["week", "month", "quarter", "year"]) expect(screenAt(`/app/journal/p/${kind}`), kind).toBe("notes.period");
    expect(screenAt("/app/journal/p/2026-W42")).toBe("notes.period");
    expect(screenAt("/app/journal/t")).toBe("notes.types");
    expect(screenAt("/app/journal/c")).toBe("notes.collections");
    expect(screenAt("/app/journal/templates")).toBe("notes.templates");
  });
});
