import { beforeAll, describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
import { matchPath } from "react-router";
import { defaultOverview, overviewOf, screenRoute, templatesPath, type AppManifest, type WorkspaceRecord } from "@lifeline/core";
import { leadsTo, templatesHref } from "@lifeline/app-notes/src/domain/addresses";

/**
 * The Journal's places (ADR 0148): Write, Reviews, Memories, Types (with
 * Templates as its second tab), then its Overview of Cards and its Settings, and every address the Journal ever had still
 * opens one of its screens and leads where it did.
 */
let JOURNAL_PLACES: typeof import("./JournalModule").JOURNAL_PLACES;
let JOURNAL_OVERVIEW_CARDS: typeof import("./JournalModule").JOURNAL_OVERVIEW_CARDS;
let APPS: AppManifest[] = [];

beforeAll(async () => {
  const { window } = new JSDOM("<!doctype html>", { url: "http://localhost/" });
  for (const name of ["window", "document", "navigator", "HTMLElement", "Element"] as const) vi.stubGlobal(name, name === "window" ? window : window[name]);
  ({ APPS } = await import("../../apps"));
  ({ JOURNAL_PLACES, JOURNAL_OVERVIEW_CARDS } = await import("./JournalModule"));
}, 180_000);

const screens = () => APPS.filter((a) => a.module === "journal").flatMap((a) => a.screens);
/** The id of the Journal screen an address (its path; any `?query` or `#hash` aside) opens, or undefined. */
const screenAt = (address: string) => {
  const { pathname } = new URL(address, "http://localhost");
  return screens().find((s) => matchPath(screenRoute(s), pathname))?.id;
};

describe("the Journal's places", () => {
  it("are Write, Reviews, Memories, Types, Overview and Settings, in that order: Templates is a tab of Types", () => {
    expect(JOURNAL_PLACES.map((p) => p.title)).toEqual(["Write", "Reviews", "Memories", "Types", "Overview", "Settings"]);
  });

  it("open today's Day, Reviews, Memories and Types, then the Module's own Overview and Settings pages", () => {
    expect(JOURNAL_PLACES.map((p) => p.screen ?? `page:${p.page}`)).toEqual(["notes.journal", "notes.reviews", "memories.memories", "notes.types", "page:overview", "page:settings"]);
    expect(screens().find((s) => s.id === "notes.reviews")?.path).toBe("journal/p");
  });

  it("keep Reviews the current place on a review's own page", () => {
    expect(JOURNAL_PLACES.filter((p) => p.nested).map((p) => p.key)).toEqual(["reviews"]);
  });

  /**
   * Every address the Journal ever had: the screen it opens, and where that screen leads (an old
   * address that moved redirects; the rest stay). Templates became Types' second tab (ADR 0148).
   */
  const OLD_ADDRESSES: [address: string, screen: string, leadsTo: string][] = [
    ["/app/journal", "notes.journal", "/app/journal"],
    ["/app/journal/p", "notes.reviews", "/app/journal/p"],
    ["/app/journal/p/week", "notes.period", "/app/journal/p/week"],
    ["/app/journal/p/month", "notes.period", "/app/journal/p/month"],
    ["/app/journal/p/quarter", "notes.period", "/app/journal/p/quarter"],
    ["/app/journal/p/year", "notes.period", "/app/journal/p/year"],
    ["/app/journal/p/2026-W42", "notes.period", "/app/journal/p/2026-W42"],
    ["/app/journal/t", "notes.types", "/app/journal/t"],
    ["/app/journal/t/e2eperson", "notes.type", "/app/journal/t/e2eperson"],
    ["/app/journal/c", "notes.collections", "/app/journal/t"],
    ["/app/journal/c/e2eperson", "notes.collection", "/app/journal/t/e2eperson"],
    ["/app/journal/templates", "notes.templates", "/app/journal/t?tab=templates"],
    ["/app/journal/templates#templates-daily", "notes.templates", "/app/journal/t?tab=templates#templates-daily"],
  ];

  it.each(OLD_ADDRESSES)("keep %s opening %s, which leads to %s", (address, screen, to) => {
    expect(screenAt(address)).toBe(screen);
    expect(leadsTo(address)).toBe(to);
  });

  it("open Templates as Types' second tab, with Types still the place", () => {
    const to = leadsTo("/app/journal/templates");
    expect(screenAt(to)).toBe("notes.types");
    expect(new URL(to, "http://localhost").searchParams.get("tab")).toBe("templates");
  });

  it("keep Templates listed, so the palette opens it by name and a Phone bar slot on it still resolves", () => {
    expect(screens().find((s) => s.id === "notes.templates")).toMatchObject({ title: "Templates" });
    expect(screens().find((s) => s.id === "notes.templates")?.hidden).toBeFalsy();
  });

  it("send a link to one type's Templates (the type editor's, the Bases') to that type on the Templates tab", () => {
    expect(templatesPath("week")).toBe("/app/journal/t?tab=templates#templates-week");
    expect(templatesPath("week")).toBe(templatesHref("week"));
    expect(screenAt(templatesPath("week"))).toBe("notes.types");
  });
});

/** The Journal's Overview (spec #903): its Cards, the ten that need no setting at first; Add a Card offers the rest. */
describe("the Journal's Overview", () => {
  const journalCards = () => APPS.filter((a) => a.module === "journal").flatMap((a) => a.cards ?? []);
  const DEFAULTS = ["notes.today", "notes.daylog", "notes.capture", "notes.on-this-day", "notes.streak", "notes.writing", "notes.recent", "notes.people", "notes.unresolved", "notes.random"];

  it("starts with the ten Cards that need no setting, in order", () => {
    expect(JOURNAL_OVERVIEW_CARDS.map((s) => s.cardId)).toEqual(DEFAULTS);
    const { items, customised } = overviewOf({} as WorkspaceRecord, "journal", defaultOverview(JOURNAL_OVERVIEW_CARDS));
    expect(items.map((i) => i.cardId)).toEqual(DEFAULTS);
    expect(customised).toBe(false);
  });

  it("leaves the other five Journal Cards to Add a Card, all of them registered", () => {
    const ids = journalCards().map((c) => c.id);
    for (const id of DEFAULTS) expect(ids, id).toContain(id);
    expect(journalCards().filter((c) => !DEFAULTS.includes(c.id)).map((c) => c.title)).toEqual(["Mentions of…", "Pinned note", "Folder", "Tag", "Saved search"]);
  });

  it("keeps an arrangement once someone made one, settings and all", () => {
    const saved = [{ instanceId: "a", cardId: "notes.folder", settings: { folder: "Work" }, x: 0, y: 0, w: 6, h: 6 }];
    expect(overviewOf({ overviews: { journal: saved } } as unknown as WorkspaceRecord, "journal", defaultOverview(JOURNAL_OVERVIEW_CARDS))).toEqual({ items: saved, customised: true });
  });
});
