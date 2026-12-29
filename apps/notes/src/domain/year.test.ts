import { describe, expect, it } from "vitest";
import { DAILY_TEMPLATE } from "./types";
import { WORD_STEPS, dayWords, daysWritten, isMonthAhead, monthName, storeYearShade, wordShade, yearBars, yearName, yearShade } from "./year";
import { periodLabel } from "./periods";
import { writtenDates } from "./written";

describe("wordShade", () => {
  it("leaves a day with no words unshaded", () => {
    expect(wordShade(0)).toBe(0);
  });

  it("shades by the steps of words, one to four", () => {
    expect(WORD_STEPS).toEqual([1, 100, 300, 700]);
    expect(wordShade(1)).toBe(1);
    expect(wordShade(99)).toBe(1);
    expect(wordShade(100)).toBe(2);
    expect(wordShade(299)).toBe(2);
    expect(wordShade(300)).toBe(3);
    expect(wordShade(700)).toBe(4);
    expect(wordShade(12_000)).toBe(4);
  });
});

describe("dayWords", () => {
  it("counts the words of the year's written Days only, as the Day says them", () => {
    const notes = [
      { type: "daily", title: "2001-02-13", body: "## Morning\n\nLunch by the river." },
      { type: "daily", title: "2001-02-14", body: DAILY_TEMPLATE },
      { type: "daily", title: "2000-12-31", body: "Last year." },
      { type: "week", title: "2001-W07", body: "A review, not a Day." },
    ] as const;
    expect([...dayWords(notes, writtenDates(notes), 2001)]).toEqual([["2001-02-13", 4]]);
  });

  it("takes which Days are written from its caller, working none out again", () => {
    const notes = [
      { type: "daily", title: "2001-02-13", body: "Lunch by the river." },
      { type: "daily", title: "2001-02-14", body: "A walk." },
    ] as const;
    expect([...dayWords(notes, new Set(["2001-02-14"]), 2001)]).toEqual([["2001-02-14", 2]]);
  });
});

describe("daysWritten", () => {
  it("says how many Days were written", () => {
    expect(daysWritten(0)).toBe("no Day written");
    expect(daysWritten(1)).toBe("1 Day written");
    expect(daysWritten(2)).toBe("2 Days written");
  });
});

describe("monthName", () => {
  const TODAY = "2001-06-15";
  it("says how many Days the month holds", () => {
    expect(monthName("2001-02", 2, TODAY)).toBe(`${periodLabel("2001-02")}, 2 Days written`);
    expect(monthName("2001-03", 1, TODAY)).toBe(`${periodLabel("2001-03")}, 1 Day written`);
    expect(monthName("2001-04", 0, TODAY)).toBe(`${periodLabel("2001-04")}, no Day written`);
  });

  it("says a month ahead is ahead, and the month holding today is not", () => {
    expect(isMonthAhead("2001-07", TODAY)).toBe(true);
    expect(isMonthAhead("2001-06", TODAY)).toBe(false);
    expect(monthName("2001-07", 0, TODAY)).toBe(`${periodLabel("2001-07")}, ahead`);
    expect(monthName("2001-06", 0, TODAY)).toBe(`${periodLabel("2001-06")}, no Day written`);
  });

  it("says the Days a month ahead holds rather than that it is ahead", () => {
    expect(monthName("2001-07", 1, TODAY)).toBe(`${periodLabel("2001-07")}, 1 Day written`);
  });
});

describe("yearName", () => {
  it("names a year by its Days written", () => {
    expect(yearName(2001, 3)).toBe("2001, 3 Days written");
    expect(yearName(2000, 0)).toBe("2000, no Day written");
  });
});

describe("yearBars", () => {
  it("has one bar per year from the earliest written Day to this year, each with its written Days", () => {
    const written = new Set(["1999-03-01", "1999-04-02", "2001-02-13"]);
    expect(yearBars(written, 2001, 2001)).toEqual([
      { year: 1999, count: 2 },
      { year: 2000, count: 0 },
      { year: 2001, count: 1 },
    ]);
  });

  it("reaches the open year when it lies outside them", () => {
    expect(yearBars(new Set(["2001-02-13"]), 2001, 1998).map((b) => b.year)).toEqual([1998, 1999, 2000, 2001]);
    expect(yearBars(new Set(["2001-02-13"]), 2001, 2003).map((b) => b.year)).toEqual([2001, 2002, 2003]);
  });

  it("reaches an open year only within ten years of the written years and this year", () => {
    const written = new Set(["1999-03-01", "2001-02-13"]);
    expect(yearBars(written, 2001, 2011).map((b) => b.year).at(-1)).toBe(2011);
    expect(yearBars(written, 2001, 1989)[0]!.year).toBe(1989);
    expect(yearBars(written, 2001, 9999).map((b) => b.year)).toEqual([1999, 2000, 2001]);
    expect(yearBars(written, 2001, 2012).map((b) => b.year)).toEqual([1999, 2000, 2001]);
    expect(yearBars(written, 2001, 1).map((b) => b.year)).toEqual([1999, 2000, 2001]);
  });
});

describe("yearShade", () => {
  const storage = () => {
    const kept = new Map<string, string>();
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  };

  it("starts at Mood, and keeps the last choice on this device", () => {
    const s = storage();
    expect(yearShade(s)).toBe("mood");
    storeYearShade(s, "words");
    expect(yearShade(s)).toBe("words");
    storeYearShade(s, "mood");
    expect(yearShade(s)).toBe("mood");
  });

  it("starts at Mood on a device that keeps nothing", () => {
    const refusing = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    expect(() => storeYearShade(refusing, "words")).not.toThrow();
    expect(yearShade(refusing)).toBe("mood");
  });
});
