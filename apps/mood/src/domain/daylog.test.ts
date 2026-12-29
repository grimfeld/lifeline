import { describe, expect, it } from "vitest";
import { daylogMood, moodDayMarks } from "./daylog";
import type { Mood } from "./types";

const mood = (title: string, level: unknown): Mood => ({ id: "m" + title, type: "mood", title, updatedAt: "", deleted: 0, tags: [], folder: "", level } as unknown as Mood);

describe("daylogMood", () => {
  it("reports the day's mood, untimed", () => {
    const [item] = daylogMood([mood("2026-09-01", 5)], "2026-09-01");
    expect(item?.kind).toBe("Felt");
    expect(item?.title).toBe("😄 Great");
    expect(item?.time).toBeNull();
  });
  it("says nothing about a day with no Mood", () => {
    expect(daylogMood([mood("2026-09-01", 5)], "2026-09-02")).toEqual([]);
  });
  it("says nothing when the stored level is junk", () => {
    expect(daylogMood([mood("2026-09-01", 42)], "2026-09-01")).toEqual([]);
  });
});

/** The Mood's day marks (ADR 0144): the Day's Mood under its date, for a stretch of dates. */
describe("moodDayMarks", () => {
  it("marks each date of the stretch with its Mood and colour, or the App's name when it has none", () => {
    const marks = moodDayMarks([mood("2026-09-01", 5), mood("2026-09-03", 1), mood("2026-08-31", 3)], "2026-09-01", "2026-09-03", "2026-09-10");
    expect([...marks.entries()]).toEqual([
      ["2026-09-01", { label: "😄 Great", color: "var(--chart-green)", order: 5 }],
      ["2026-09-02", { label: "Mood" }],
      ["2026-09-03", { label: "😞 Rough", color: "var(--chart-red)", order: 1 }],
    ]);
  });
  it("leaves out the days still ahead, which can't have a Mood", () => {
    const marks = moodDayMarks([], "2026-09-09", "2026-09-12", "2026-09-10");
    expect([...marks.keys()]).toEqual(["2026-09-09", "2026-09-10"]);
  });
  it("reads a junk level as no Mood", () => {
    expect(moodDayMarks([mood("2026-09-01", 42)], "2026-09-01", "2026-09-01", "2026-09-01").get("2026-09-01")).toEqual({ label: "Mood" });
  });
  it("is empty for a stretch wholly ahead", () => {
    expect(moodDayMarks([], "2026-09-11", "2026-09-30", "2026-09-10").size).toBe(0);
  });
});
