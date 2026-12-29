import { describe, expect, it } from "vitest";
import { initApps } from "../registry";
import type { AppManifest } from "../manifest";
import type { DayMark, DaylogProvider } from "./daylog";
import { useDayMark, useDayMarks } from "./daylog";

const Dialog = () => null;
const mark = (label: string, color?: string): DayMark => ({ label, color, open: { dialog: Dialog, initial: { date: label } } });

const app = (id: string, daylog?: DaylogProvider): AppManifest => ({ id, title: id, types: [], screens: [], cards: [], commands: [], daylog });
/** A provider of Daylog lines only, as most Apps are: it offers no day mark. */
const linesOnly = (appId: string): DaylogProvider => ({ appId, useItems: () => [] });
/** A provider marking the dates it is given, the way it would read them for a stretch. */
const marking = (appId: string, marks: Record<string, DayMark>, asked: [string, string][] = []): DaylogProvider => ({
  appId,
  useItems: () => [],
  useDayMarks(from, to) {
    asked.push([from, to]);
    return new Map(Object.entries(marks).filter(([d]) => d >= from && d <= to));
  },
});

/**
 * The read composes the providers' hooks and calls none of React's itself, so
 * it runs here as a plain call over providers whose hooks are plain too.
 */
const read = <T>(hook: () => T): T => hook();

/** The day mark (ADR 0144): an optional Daylog read over a stretch of dates. */
describe("useDayMarks", () => {
  it("is empty when no App offers a day mark", () => {
    initApps([app("tasks", linesOnly("tasks")), app("plain")]);
    expect(read(() => useDayMarks("2026-10-01", "2026-10-31")).size).toBe(0);
    expect(read(() => useDayMark("2026-10-03"))).toBeNull();
  });

  it("reads the stretch from the one App that offers it, naming the App", () => {
    const asked: [string, string][] = [];
    const great = mark("Great", "var(--chart-green)");
    initApps([app("tasks", linesOnly("tasks")), app("mood", marking("mood", { "2026-10-02": great, "2026-10-09": mark("Meh") }, asked))]);
    const marks = read(() => useDayMarks("2026-10-01", "2026-10-07"));
    expect(asked).toEqual([["2026-10-01", "2026-10-07"]]);
    expect([...marks.entries()]).toEqual([["2026-10-02", { ...great, appId: "mood" }]]);
  });

  it("keeps the first App's mark for a date two Apps mark", () => {
    initApps([
      app("mood", marking("mood", { "2026-10-02": mark("Great") })),
      app("sleep", marking("sleep", { "2026-10-02": mark("8h"), "2026-10-03": mark("6h") })),
    ]);
    const marks = read(() => useDayMarks("2026-10-01", "2026-10-07"));
    expect([...marks.entries()].map(([d, m]) => [d, m.appId, m.label])).toEqual([
      ["2026-10-02", "mood", "Great"],
      ["2026-10-03", "sleep", "6h"],
    ]);
  });

  it("reads one date as its mark, or null", () => {
    initApps([app("mood", marking("mood", { "2026-10-02": mark("Great") }))]);
    expect(read(() => useDayMark("2026-10-02"))?.label).toBe("Great");
    expect(read(() => useDayMark("2026-10-03"))).toBeNull();
  });
});
