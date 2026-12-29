import { describe, expect, it } from "vitest";
import { formatHuman } from "@lifeline/core";
import { DAILY_TEMPLATE } from "./types";
import { dayName, hasPhoto, moodFace, moodOf, monthWeeks } from "./month";

describe("monthWeeks", () => {
  it("lays a month out as weeks from Monday, each keyed by its week, with no day of another month", () => {
    // February 2001 starts on a Thursday and ends on a Wednesday.
    const weeks = monthWeeks("2001-02-14");
    expect(weeks.map((w) => w.key)).toEqual(["2001-W05", "2001-W06", "2001-W07", "2001-W08", "2001-W09"]);
    expect(weeks[0]!.days).toEqual([null, null, null, "2001-02-01", "2001-02-02", "2001-02-03", "2001-02-04"]);
    expect(weeks[4]!.days).toEqual(["2001-02-26", "2001-02-27", "2001-02-28", null, null, null, null]);
    expect(weeks.flatMap((w) => w.days).filter(Boolean)).toHaveLength(28);
  });

  it("keys a week across the new year by the year holding its Thursday", () => {
    expect(monthWeeks("2026-01-10")[0]!.key).toBe("2026-W01");
    expect(monthWeeks("2027-01-10")[0]!.key).toBe("2026-W53");
  });

  it("ends with the last month a date can hold", () => {
    expect(monthWeeks("9999-12-01")).toHaveLength(5);
  });
});

describe("moodOf", () => {
  const open = { dialog: () => null };
  it("reads the Mood App's mark that holds a Mood as its label and colour", () => {
    expect(moodOf({ appId: "mood", label: "🙂 Good", color: "red", open })).toEqual({ label: "🙂 Good", color: "red" });
  });

  it("leaves out a Mood not set, and another App's mark however coloured", () => {
    expect(moodOf({ appId: "mood", label: "Mood", open })).toBeUndefined();
    expect(moodOf({ appId: "workout", label: "💪 Legs", color: "blue", open })).toBeUndefined();
    expect(moodOf(undefined)).toBeUndefined();
  });
});

describe("moodFace", () => {
  it("splits a Mood's label into the face it opens with and its word", () => {
    expect(moodFace("🙂 Good")).toEqual({ face: "🙂", word: "Good" });
    expect(moodFace("Good")).toEqual({ face: "", word: "Good" });
  });
});

describe("dayName", () => {
  const date = "2001-02-14";
  it("says the date, that it is written, and its Mood", () => {
    expect(dayName(date, { written: true, mood: "🙂 Good" })).toBe(`${formatHuman(date)}, written, Mood: Good`);
  });

  it("says a Day is not written, and leaves out a Mood not set", () => {
    expect(dayName(date, { written: false })).toBe(`${formatHuman(date)}, not written`);
  });

  it("says when it holds photos", () => {
    expect(dayName(date, { written: true, photo: true })).toBe(`${formatHuman(date)}, written, with photos`);
  });
});

describe("hasPhoto", () => {
  it("finds an image embedded in a Day's words, and nothing else", () => {
    expect(hasPhoto("At the beach.\n\n![[beach.jpg]]")).toBe(true);
    expect(hasPhoto("See [[beach.jpg]] and ![[Other note]].")).toBe(false);
    expect(hasPhoto(DAILY_TEMPLATE)).toBe(false);
    expect(hasPhoto(undefined)).toBe(false);
  });
});
