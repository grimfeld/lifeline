import { describe, expect, it } from "vitest";
import { DAYS_PAGE, closeRange, daysRows, daysWindow, growWindow, type DaysRow } from "./days";
import { DAILY_TEMPLATE } from "./types";
import { writtenDates } from "./written";

const day = (title: string, body: string) => ({ type: "daily", title, body });

/** The rows as one short word each: `W2025-W14` a week line, a date a Day (`?` unwritten), `4q` a quiet line. */
const read = (rows: DaysRow[]) => rows.map((r) => (r.kind === "week" ? `W${r.key}` : r.kind === "quiet" ? `${r.count}q${r.opened ? " open" : ""}` : r.written ? r.date : `${r.date}?`));
const days = (rows: DaysRow[]) => rows.filter((r) => r.kind === "day").map((r) => r.date);

describe("daysRows", () => {
  it("lists the written Days newest first, each week's line above its first one", () => {
    const written = new Set(["2025-04-03", "2025-04-02", "2025-03-30", "2025-03-29"]);
    expect(read(daysRows(written, "2025-04-03"))).toEqual(["W2025-W14", "2025-04-03", "2025-04-02", "2q", "W2025-W13", "2025-03-30", "2025-03-29"]);
  });

  it("never lists a Day holding only its Template as written", () => {
    const written = writtenDates([day("2025-04-02", "Rain."), day("2025-04-03", DAILY_TEMPLATE)]);
    expect(days(daysRows(written, "2025-04-02"))).toEqual(["2025-04-02"]);
  });

  it("folds nothing when no day between two listed ones is unwritten", () => {
    const written = new Set(["2025-04-01", "2025-04-02"]);
    expect(daysRows(written, "2025-04-02").some((r) => r.kind === "quiet")).toBe(false);
  });

  it("folds one quiet day", () => {
    const rows = daysRows(new Set(["2025-04-01", "2025-04-03"]), "2025-04-03");
    expect(rows).toContainEqual({ kind: "quiet", from: "2025-04-02", to: "2025-04-02", count: 1, opened: false });
  });

  it("folds a run at the start of the list and one at its end, and nothing beyond either end", () => {
    const written = new Set(["2025-04-02", "2025-04-07", "2025-04-08", "2025-04-13"]);
    expect(read(daysRows(written, "2025-04-13"))).toEqual(["W2025-W15", "2025-04-13", "4q", "2025-04-08", "2025-04-07", "4q", "W2025-W14", "2025-04-02"]);
  });

  it("folds around the open Day, which shows even when it is not written", () => {
    const written = new Set(["2025-04-07", "2025-04-13"]);
    expect(read(daysRows(written, "2025-04-10"))).toEqual(["W2025-W15", "2025-04-13", "2q", "2025-04-10?", "2q", "2025-04-07"]);
  });

  it("folds between the open Day and the written ones when it is past either end of them", () => {
    const written = new Set(["2025-04-07"]);
    expect(read(daysRows(written, "2025-04-10"))).toEqual(["W2025-W15", "2025-04-10?", "2q", "2025-04-07"]);
    expect(read(daysRows(written, "2025-04-04"))).toEqual(["W2025-W15", "2025-04-07", "2q", "W2025-W14", "2025-04-04?"]);
  });

  it("counts a run of years without listing its days", () => {
    const rows = daysRows(new Set(["2015-01-01", "2025-01-01"]), "2025-01-01");
    expect(read(rows)).toEqual(["W2025-W01", "2025-01-01", "3652q", "W2015-W01", "2015-01-01"]);
  });

  it("opens a quiet run to the days it holds, with the line of each week they are in", () => {
    const written = new Set(["2025-04-05", "2025-04-08"]);
    expect(read(daysRows(written, "2025-04-08", [{ from: "2025-04-06", to: "2025-04-07" }]))).toEqual([
      "W2025-W15", "2025-04-08", "2q open", "2025-04-07?", "W2025-W14", "2025-04-06?", "2025-04-05",
    ]);
  });

  it("keeps both halves open when the open Day splits a run that was opened", () => {
    const written = new Set(["2025-04-07", "2025-04-13"]);
    const rows = daysRows(written, "2025-04-10", [{ from: "2025-04-08", to: "2025-04-12" }]);
    expect(read(rows).filter((r) => r.endsWith("open"))).toEqual(["2q open", "2q open"]);
  });
});

describe("daysWindow", () => {
  /** `n` written Days, one a day from 2000-01-01; the newest is the first. */
  const rows = (n: number) => daysRows(new Set(Array.from({ length: n }, (_, i) => new Date(Date.UTC(2000, 0, 1 + i)).toISOString().slice(0, 10))), "2000-01-01");
  const drawn = (all: DaysRow[], w: { from: number; to: number }) => all.slice(w.from, w.to);
  const ends = (all: DaysRow[], w: { from: number; to: number }) => [drawn(all, w)[0]?.kind, days(drawn(all, w))[0], days(drawn(all, w)).at(-1), days(drawn(all, w)).length];

  it("draws the first 14 Days when the open one is among them, week lines not counted", () => {
    expect(DAYS_PAGE).toBe(14);
    const all = rows(60);
    expect(ends(all, daysWindow(all, "2000-02-29"))).toEqual(["week", "2000-02-29", "2000-02-16", 14]); // the newest
    expect(ends(all, daysWindow(all, "2000-02-17"))).toEqual(["week", "2000-02-29", "2000-02-16", 14]); // the 13th newest
  });

  it("draws from the open Day's week when it is further down, so that week is whole under its line", () => {
    const all = rows(60);
    expect(ends(all, daysWindow(all, "2000-01-30"))).toEqual(["week", "2000-01-30", "2000-01-17", 14]); // a Sunday, its week's newest
    expect(ends(all, daysWindow(all, "2000-01-29"))).toEqual(["week", "2000-01-30", "2000-01-17", 14]);
    expect(ends(all, daysWindow(all, "2000-01-31"))).toEqual(["week", "2000-02-06", "2000-01-24", 14]); // a Monday, its week's oldest
  });

  it("stops at the oldest Day", () => {
    const all = rows(60);
    const w = daysWindow(all, "2000-01-02");
    expect(ends(all, w)).toEqual(["week", "2000-01-02", "2000-01-01", 2]);
    expect(w.to).toBe(all.length);
  });

  it("starts at the newest Day when the open one is not listed", () => {
    const all = rows(5);
    expect(daysWindow(all, "1999-01-01")).toEqual({ from: 0, to: all.length });
  });

  it("grows by 14 older Days, or 14 newer ones, never past either end", () => {
    const all = rows(60);
    const first = daysWindow(all, "2000-01-30");
    const older = growWindow(all, first, "older");
    expect(ends(all, older)).toEqual(["week", "2000-01-30", "2000-01-03", 28]);
    const newer = growWindow(all, first, "newer");
    expect(ends(all, newer)).toEqual(["week", "2000-02-13", "2000-01-17", 28]);
    expect(growWindow(all, older, "older").to).toBe(all.length);
    expect(growWindow(all, growWindow(all, growWindow(all, newer, "newer"), "newer"), "newer").from).toBe(0);
  });
});

describe("closeRange", () => {
  it("closes one half of an opened run the open Day split, and keeps the other open", () => {
    // 2025-04-02..04-12 opened, then the open Day 04-07 splits it: closing the newer half keeps the older one.
    const opened = [{ from: "2025-04-02", to: "2025-04-12" }];
    expect(closeRange(opened, { from: "2025-04-08", to: "2025-04-12" })).toEqual([{ from: "2025-04-02", to: "2025-04-07" }]);
    const rows = daysRows(new Set(["2025-04-01", "2025-04-13"]), "2025-04-07", closeRange(opened, { from: "2025-04-08", to: "2025-04-12" }));
    expect(rows.filter((r) => r.kind === "quiet").map((r) => r.kind === "quiet" && r.opened)).toEqual([false, true]);
  });

  it("keeps both outer parts of a range wider than the run closed, and drops ranges inside it", () => {
    const opened = [
      { from: "2025-04-01", to: "2025-04-20" },
      { from: "2025-04-11", to: "2025-04-12" },
      { from: "2025-05-01", to: "2025-05-03" },
    ];
    expect(closeRange(opened, { from: "2025-04-10", to: "2025-04-14" })).toEqual([
      { from: "2025-04-01", to: "2025-04-09" },
      { from: "2025-04-15", to: "2025-04-20" },
      { from: "2025-05-01", to: "2025-05-03" },
    ]);
  });
});
