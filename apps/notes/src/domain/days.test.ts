import { describe, expect, it } from "vitest";
import { DAYS_PAGE, daysRows, daysWindow, growWindow } from "./days";
import { DAILY_TEMPLATE } from "./types";
import { writtenDates } from "./written";

const day = (title: string, body: string) => ({ type: "daily", title, body });

describe("daysRows", () => {
  it("lists the written Days newest first", () => {
    const written = new Set(["2025-04-02", "2025-04-05", "2024-12-31"]);
    expect(daysRows(written, "2025-04-05")).toEqual([
      { kind: "day", date: "2025-04-05", written: true },
      { kind: "day", date: "2025-04-02", written: true },
      { kind: "day", date: "2024-12-31", written: true },
    ]);
  });

  it("never lists a Day holding only its Template as written", () => {
    const written = writtenDates([day("2025-04-02", "Rain."), day("2025-04-03", DAILY_TEMPLATE)]);
    expect(daysRows(written, "2025-04-02").map((r) => r.date)).toEqual(["2025-04-02"]);
  });

  it("shows the open Day in its place even when it is not written", () => {
    const written = new Set(["2025-04-01", "2025-04-05"]);
    expect(daysRows(written, "2025-04-03")).toEqual([
      { kind: "day", date: "2025-04-05", written: true },
      { kind: "day", date: "2025-04-03", written: false },
      { kind: "day", date: "2025-04-01", written: true },
    ]);
  });
});

describe("daysWindow", () => {
  /** `n` written Days, one a day from 2000-01-01; the newest is row 0. */
  const rows = (n: number) => daysRows(new Set(Array.from({ length: n }, (_, i) => new Date(Date.UTC(2000, 0, 1 + i)).toISOString().slice(0, 10))), "2000-01-01");

  it("draws the first 14 Days when the open one is among them", () => {
    expect(DAYS_PAGE).toBe(14);
    expect(daysWindow(rows(60), "2000-02-29")).toEqual({ from: 0, to: 14 }); // the newest
    expect(daysWindow(rows(60), "2000-02-17")).toEqual({ from: 0, to: 14 }); // the 13th newest, row 12
  });

  it("draws 14 Days from the open one when it is further down", () => {
    expect(daysWindow(rows(60), "2000-01-31")).toEqual({ from: 29, to: 43 });
  });

  it("stops at the oldest Day", () => {
    expect(daysWindow(rows(60), "2000-01-03")).toEqual({ from: 57, to: 60 });
  });

  it("starts at the newest Day when the open one is not listed", () => {
    expect(daysWindow(rows(5), "1999-01-01")).toEqual({ from: 0, to: 5 });
  });

  it("grows by 14 older Days, or 14 newer ones, never past either end", () => {
    expect(growWindow({ from: 10, to: 24 }, 30, "older")).toEqual({ from: 10, to: 30 });
    expect(growWindow({ from: 0, to: 14 }, 100, "older")).toEqual({ from: 0, to: 28 });
    expect(growWindow({ from: 20, to: 34 }, 100, "newer")).toEqual({ from: 6, to: 34 });
    expect(growWindow({ from: 10, to: 24 }, 100, "newer")).toEqual({ from: 0, to: 24 });
  });
});
