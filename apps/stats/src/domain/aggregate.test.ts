import { describe, expect, it } from "vitest";
import {
  average,
  booleanHeadline,
  checklist,
  cleanItemList,
  collectedItems,
  collectionUniverse,
  currentStreak,
  dailySeries,
  dayKey,
  headline,
  longestStreak,
  markedDays,
  noonOf,
  periodStart,
  previousPeriodHeadline,
  dayAmount,
  isMet,
  metDays,
  quotaStreak,
  trailingDays,
  quotaOf,
  quotaReading,
} from "./aggregate";
import type { Entry } from "./types";

const now = new Date(2026, 7, 16, 15, 0); // local Aug 16 2026, 15:00
function e(day: string, value = 1, item = ""): Entry {
  return { id: `${day}-${value}-${item}`, type: "stat_entry", title: "", tags: [], folder: "", createdAt: day, updatedAt: "", deleted: 0, statId: "s", value, item, ts: new Date(`${day}T10:00`).toISOString() };
}

describe("periods", () => {
  it("week/month are trailing windows, year is YTD, all is unbounded", () => {
    expect(dayKey(periodStart("week", now)!)).toBe("2026-08-10");
    expect(dayKey(periodStart("month", now)!)).toBe("2026-07-18");
    expect(dayKey(periodStart("year", now)!)).toBe("2026-01-01");
    expect(periodStart("all", now)).toBeNull();
  });
});

describe("additive", () => {
  it("zero-fills days and accumulates", () => {
    const pts = dailySeries([e("2026-08-14", 10), e("2026-08-14", 5), e("2026-08-16", 1)], "week", now);
    expect(pts.map((p) => p.sum)).toEqual([0, 0, 0, 0, 15, 0, 1]);
    expect(pts.at(-1)?.cumulative).toBe(16);
    expect(headline("additive", [e("2026-08-01", 3), e("2026-08-15", 4)], "week", now)).toBe(4);
  });
  it("previous-period sum covers the window just before the period", () => {
    const es = [e("2026-08-02", 1), e("2026-08-03", 2), e("2026-08-09", 4), e("2026-08-10", 8), e("2026-07-17", 16), e("2026-06-01", 32), e("2025-12-31", 64), e("2025-01-01", 128)];
    expect(previousPeriodHeadline(es, "week", now)).toBe(6); // Aug 3–9
    expect(previousPeriodHeadline(es, "month", now)).toBe(16); // Jun 18–Jul 17 (Jun 1 excluded)
    expect(previousPeriodHeadline(es, "year", now)).toBe(192); // 2025
    expect(previousPeriodHeadline(es, "all", now)).toBeNull();
  });
});

describe("measurement", () => {
  it("headline is the latest reading in period; average is the mean", () => {
    const es = [e("2026-08-01", 80), e("2026-08-12", 78), e("2026-08-15", 79)];
    expect(headline("measurement", es, "week", now)).toBe(79);
    expect(average(es, "week", now)).toBe(78.5);
    expect(headline("measurement", es.slice(0, 1), "week", now)).toBeNull();
  });
});

describe("boolean", () => {
  it("dedupes marks per day and counts against 7/30 denominators", () => {
    const days = markedDays([e("2026-08-15"), e("2026-08-15"), e("2026-08-01")]);
    expect(days.size).toBe(2);
    expect(booleanHeadline(days, "week", now)).toEqual({ count: 1, denominator: 7 });
    expect(booleanHeadline(days, "all", now)).toEqual({ count: 2, denominator: null });
  });
  it("current streak survives an unmarked today; longest is the best run ever", () => {
    const days = new Set(["2026-08-13", "2026-08-14", "2026-08-15", "2026-08-01", "2026-08-02", "2026-08-03", "2026-08-04"]);
    expect(currentStreak(days, now)).toBe(3);
    expect(currentStreak(new Set(["2026-08-14"]), now)).toBe(0);
    expect(longestStreak(days)).toBe(4);
  });
  it("pins marks to local noon", () => {
    expect(dayKey(noonOf("2026-03-29"))).toBe("2026-03-29");
    expect(new Date(noonOf("2026-03-29")).getHours()).toBe(12);
  });
});

describe("collection", () => {
  it("dedupes by trimmed, case-folded name; first spelling wins", () => {
    const items = collectedItems([e("2026-08-02", 1, "france"), e("2026-08-01", 1, " France "), e("2026-08-03", 1, "Spain")]);
    expect(items.map((i) => i.name)).toEqual(["France", "Spain"]);
  });
});

describe("collection item list", () => {
  it("cleans a list: trims, drops blanks, dedupes by normalised name keeping the first spelling", () => {
    expect(cleanItemList([" France", "", "japan", "France ", "Japan", "  "])).toEqual(["France", "japan"]);
  });

  it("the list's length is the universe when there is one", () => {
    expect(collectionUniverse({ items: ["a", "b"], universeSize: 195 })).toBe(2);
    expect(collectionUniverse({ items: [], universeSize: 195 })).toBe(195);
    expect(collectionUniverse({ universeSize: 0 })).toBe(0);
  });

  it("checklist: list order, ticked by first collection, then collected items off the list", () => {
    const rows = checklist(["Peru", "France", "Japan"], [e("2026-08-10", 1, "france"), e("2026-08-01", 1, "France"), e("2026-08-05", 1, "Chile")]);
    expect(rows).toEqual([
      { name: "Peru", listed: true, collectedAt: null },
      { name: "France", listed: true, collectedAt: new Date("2026-08-01T10:00").toISOString() },
      { name: "Japan", listed: true, collectedAt: null },
      { name: "Chile", listed: false, collectedAt: new Date("2026-08-05T10:00").toISOString() },
    ]);
  });
});

/** An Entry of `value` at `time` on `day`, local. */
function at(day: string, time: string, value: number): Entry {
  return { ...e(day, value), id: `${day}T${time}-${value}`, ts: new Date(`${day}T${time}`).toISOString() };
}

describe("daily quota", () => {
  it("today's amount is the sum of today's local Entries, whatever time they were logged", () => {
    const es = [at("2026-08-16", "00:05", 10), at("2026-08-16", "23:55", 20), at("2026-08-15", "23:59", 40), at("2026-08-17", "00:01", 80)];
    expect(dayAmount(es, "2026-08-16")).toBe(30);
    expect(dayAmount([], "2026-08-16")).toBe(0);
  });

  it("a day is met at the Quota or over it, not under it", () => {
    expect(isMet(100, 100)).toBe(true);
    expect(isMet(130, 100)).toBe(true);
    expect(isMet(99.99, 100)).toBe(false);
  });

  it("decimals are judged as shown, to two places", () => {
    // 0.1 + 0.7 is 0.7999999999999999 in floating point; the app shows 0.8.
    expect(dayAmount([e("2026-08-16", 0.1), e("2026-08-16", 0.7)], "2026-08-16")).toBe(0.8);
    expect(metDays([e("2026-08-16", 0.1), e("2026-08-16", 0.7)], 0.8, now)).toEqual(new Set(["2026-08-16"]));
  });

  it("no Quota, zero or negative, meets no day", () => {
    expect(isMet(5, 0)).toBe(false);
    expect(metDays([e("2026-08-16", 5)], 0, now).size).toBe(0);
    expect(metDays([e("2026-08-16", 5)], -1, now).size).toBe(0);
    expect(quotaStreak([e("2026-08-16", 5)], 0, now)).toEqual({ current: 0, best: 0 });
  });

  it("a day still to come never counts, in the current Streak or the best one", () => {
    const es = [e("2026-08-15", 100), e("2026-08-17", 100), e("2026-08-18", 100), e("2026-08-19", 100)];
    expect(metDays(es, 100, now)).toEqual(new Set(["2026-08-15"]));
    expect(quotaStreak(es, 100, now)).toEqual({ current: 1, best: 1 });
  });

  it("a today not yet met doesn't break the Streak; a past day not met does", () => {
    const es = [e("2026-08-12", 100), e("2026-08-13", 50), e("2026-08-14", 100), e("2026-08-15", 120), e("2026-08-16", 40)];
    expect(quotaStreak(es, 100, now)).toEqual({ current: 2, best: 2 });
    expect(quotaStreak([...es, e("2026-08-16", 60)], 100, now)).toEqual({ current: 3, best: 3 });
  });

  it("backdating an Entry, or deleting one, re-judges its day and the Streak", () => {
    const es = [e("2026-08-14", 100), e("2026-08-15", 60), e("2026-08-16", 100)];
    expect(quotaStreak(es, 100, now).current).toBe(1);
    const backdated = [...es, at("2026-08-15", "21:00", 40)];
    expect(quotaStreak(backdated, 100, now).current).toBe(3);
    expect(quotaStreak(backdated.filter((x) => x.value !== 60), 100, now).current).toBe(1);
  });

  it("changing the Quota re-judges every past day", () => {
    const es = [e("2026-08-14", 60), e("2026-08-15", 60), e("2026-08-16", 100)];
    expect(quotaStreak(es, 100, now)).toEqual({ current: 1, best: 1 });
    expect(quotaStreak(es, 50, now)).toEqual({ current: 3, best: 3 });
  });

  it("the last days run oldest first and end today", () => {
    expect(trailingDays(3, now)).toEqual(["2026-08-14", "2026-08-15", "2026-08-16"]);
    expect(trailingDays(14, now)).toHaveLength(14);
  });
});

describe("today against the Quota", () => {
  it("reads today's amount, whether it's met, and the Streak", () => {
    const es = [e("2026-08-15", 100), e("2026-08-16", 40), e("2026-08-16", 90)];
    expect(quotaReading(es, 100, now)).toEqual({ amount: 130, quota: 100, met: true, current: 2, best: 2 });
    expect(quotaReading([], 100, now)).toEqual({ amount: 0, quota: 100, met: false, current: 0, best: 0 });
  });
});

describe("reading a Quota", () => {
  it("an Additive Stat's positive Quota stands, decimals included", () => {
    expect(quotaOf({ kind: "additive", quota: 100 })).toBe(100);
    expect(quotaOf({ kind: "additive", quota: 0.5 })).toBe(0.5);
  });
  it("none, zero, negative or not a number is no Quota", () => {
    for (const quota of [undefined, null, 0, -5, Number.NaN, "", "12"]) expect(quotaOf({ kind: "additive", quota })).toBe(0);
  });
  it("a Quota on another kind (a Base cell, the Vault, the connector) is ignored", () => {
    for (const kind of ["measurement", "boolean", "collection"] as const) expect(quotaOf({ kind, quota: 100 })).toBe(0);
  });
});
