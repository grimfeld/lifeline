// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { journalOpening, rememberJournalPlace, saveJournalOpening, whereTheJournalOpens } from "./journalOpening";

/**
 * Where the Journal opens (spec #903): what opening the Journal from the Hub
 * shows, kept on this device for each Workspace. Open today and links to a
 * date never ask it.
 */
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("where the Journal opens", () => {
  it("is today's Day at first", () => {
    expect(journalOpening("home")).toBe("today");
    expect(whereTheJournalOpens("home")).toBe("/app/journal");
  });

  it("is this month's review once the month is chosen", () => {
    saveJournalOpening("home", "month");
    expect(journalOpening("home")).toBe("month");
    expect(whereTheJournalOpens("home")).toBe("/app/journal/p/month");
  });

  it("is where it was left off once that is chosen, query and all", () => {
    saveJournalOpening("home", "left-off");
    rememberJournalPlace("home", "/app/journal/p/2026-W42");
    expect(whereTheJournalOpens("home")).toBe("/app/journal/p/2026-W42");
    rememberJournalPlace("home", "/app/journal/t?tab=templates");
    expect(whereTheJournalOpens("home")).toBe("/app/journal/t?tab=templates");
    rememberJournalPlace("home", "/module/journal/overview");
    expect(whereTheJournalOpens("home")).toBe("/module/journal/overview");
  });

  it("is today's Day when it was left off nowhere yet", () => {
    saveJournalOpening("home", "left-off");
    expect(whereTheJournalOpens("home")).toBe("/app/journal");
  });

  it("never leaves off at the Module's own address, which only leads on, nor in Settings", () => {
    saveJournalOpening("home", "left-off");
    rememberJournalPlace("home", "/app/journal/p/week");
    rememberJournalPlace("home", "/module/journal");
    rememberJournalPlace("home", "/module/journal/settings");
    expect(whereTheJournalOpens("home")).toBe("/app/journal/p/week");
  });

  it("never leaves off at the Module's own address with a slash after it, which would only lead back to itself", () => {
    saveJournalOpening("home", "left-off");
    rememberJournalPlace("home", "/app/journal/p/week");
    rememberJournalPlace("home", "/module/journal/");
    rememberJournalPlace("home", "/module/journal/settings/");
    expect(whereTheJournalOpens("home")).toBe("/app/journal/p/week");
  });

  it("remembers where it was left off even while another choice holds, for when it is chosen", () => {
    rememberJournalPlace("home", "/app/journal/p");
    expect(whereTheJournalOpens("home")).toBe("/app/journal");
    saveJournalOpening("home", "left-off");
    expect(whereTheJournalOpens("home")).toBe("/app/journal/p");
  });

  it("is kept apart for each Workspace", () => {
    saveJournalOpening("home", "month");
    expect(whereTheJournalOpens("work")).toBe("/app/journal");
  });

  it("reads an unknown saved value as today", () => {
    localStorage.setItem("lifeline:journal-opens:home", "somewhere");
    expect(journalOpening("home")).toBe("today");
  });

  it("throws when the choice can't be saved, and keeps the one before", () => {
    saveJournalOpening("home", "month");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => saveJournalOpening("home", "left-off")).toThrow();
    expect(journalOpening("home")).toBe("month");
  });
});
