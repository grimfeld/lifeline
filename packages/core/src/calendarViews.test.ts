import { describe, expect, it } from "vitest";
import { CALENDAR_PLACES, calendarPlaceHref, calendarPlaceOf, stepView, upcomingDayRows, upcomingRuns, viewDays } from "./calendarViews";
import type { SurfaceItem } from "./contracts/surface";
import type { SurfaceTimedItem } from "./contracts/timed";

// 2026-10-15 is a Thursday.
const THU = "2026-10-15";

describe("the days a Calendar view shows", () => {
  it("starts 3 Day on the day in view, not on a week boundary", () => {
    expect(viewDays("3day", THU)).toEqual(["2026-10-15", "2026-10-16", "2026-10-17"]);
  });

  it("shows the Monday-started week holding the day", () => {
    const week = viewDays("week", THU);
    expect(week).toHaveLength(7);
    expect(week[0]).toBe("2026-10-12");
    expect(week[6]).toBe("2026-10-18");
  });

  it("lays Month out as six weeks from the week holding the 1st", () => {
    const grid = viewDays("month", THU);
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe("2026-09-28");
    expect(grid).toContain("2026-10-31");
  });
});

describe("paging a Calendar view", () => {
  it("moves Day by one, 3 Day by three, Week by seven", () => {
    expect(stepView("day", THU, 1)).toBe("2026-10-16");
    expect(stepView("3day", THU, 1)).toBe("2026-10-18");
    expect(stepView("3day", THU, -1)).toBe("2026-10-12");
    expect(stepView("week", THU, -1)).toBe("2026-10-08");
  });

  it("moves Month by a month, keeping the day and clamping it", () => {
    expect(stepView("month", THU, 1)).toBe("2026-11-15");
    expect(stepView("month", "2026-01-31", 1)).toBe("2026-02-28");
    expect(stepView("month", "2026-01-10", -1)).toBe("2025-12-10");
    expect(stepView("month", "2026-12-10", 1)).toBe("2027-01-10");
  });
});

describe("Upcoming's runs of days", () => {
  const busy = new Set(["2026-10-15", "2026-10-19"]);

  it("folds a stretch of empty days into one line", () => {
    expect(upcomingRuns("2026-10-15", "2026-10-20", (d) => busy.has(d))).toEqual([
      { kind: "day", date: "2026-10-15" },
      { kind: "empty", from: "2026-10-16", to: "2026-10-18" },
      { kind: "day", date: "2026-10-19" },
      { kind: "empty", from: "2026-10-20", to: "2026-10-20" },
    ]);
  });

  it("always shows a kept day in full, even with nothing on", () => {
    expect(upcomingRuns("2026-10-16", "2026-10-18", () => false, ["2026-10-17"])).toEqual([
      { kind: "empty", from: "2026-10-16", to: "2026-10-16" },
      { kind: "day", date: "2026-10-17" },
      { kind: "empty", from: "2026-10-18", to: "2026-10-18" },
    ]);
  });

  it("breaks an empty run at the month's end, so each month keeps its heading", () => {
    expect(upcomingRuns("2026-10-30", "2026-11-02", () => false)).toEqual([
      { kind: "empty", from: "2026-10-30", to: "2026-10-31" },
      { kind: "empty", from: "2026-11-01", to: "2026-11-02" },
    ]);
  });
});

describe("the Calendar's places", () => {
  it("lists the five views, then Events, then Settings", () => {
    expect(CALENDAR_PLACES.map((p) => p.title)).toEqual(["Upcoming", "Day", "3 Day", "Week", "Month", "Events", "Settings"]);
  });

  it("marks the view an address names as current", () => {
    expect(calendarPlaceOf("/calendar", "?view=day", "week")).toBe("day");
    expect(calendarPlaceOf("/calendar", "?view=3day&d=2026-10-15", "week")).toBe("3day");
    expect(calendarPlaceOf("/calendar", "?d=2026-10-15&view=month", "week")).toBe("month");
  });

  it("marks the view the Calendar opens on when the address names none, or one it doesn't know", () => {
    expect(calendarPlaceOf("/calendar", "", "week")).toBe("week");
    expect(calendarPlaceOf("/calendar/", "?d=2026-10-15", "upcoming")).toBe("upcoming");
    expect(calendarPlaceOf("/calendar", "?view=fortnight", "day")).toBe("day");
  });

  it("marks Settings on its own address, whatever the view before it", () => {
    expect(calendarPlaceOf("/calendar/settings", "", "week")).toBe("settings");
    expect(calendarPlaceOf("/calendar/settings", "?view=day", "week")).toBe("settings");
  });

  it("marks Events on its own address, whatever its tab", () => {
    expect(calendarPlaceOf("/calendar/events", "?tab=templates", "week")).toBe("events");
    expect(calendarPlaceOf("/calendar/events", "", "week")).toBe("events");
  });

  it("gives each view its address, keeping the day in view unless it is today", () => {
    expect(calendarPlaceHref("day", "2026-10-15")).toBe("/calendar?view=day&d=2026-10-15");
    expect(calendarPlaceHref("month")).toBe("/calendar?view=month");
    expect(calendarPlaceHref("settings", "2026-10-15")).toBe("/calendar/settings");
    expect(calendarPlaceHref("events", "2026-10-15")).toBe("/calendar/events");
  });
});

describe("the rows an Upcoming day gets", () => {
  const work = (key: string, more: Partial<SurfaceItem> = {}): SurfaceItem => ({ key, appId: "tasks", itemId: key, title: key, date: THU, displayDate: THU, urgency: "upcoming", tags: [], start: null, ...more });
  const timed = (key: string, more: Partial<SurfaceTimedItem> = {}): SurfaceTimedItem => ({ key, appId: "calendar", itemId: key, title: key, date: THU, tags: [], start: null, end: null, ...more });
  const items = [
    work("unblocked"),
    // A blocked Task: its own row and two blocks, one on its own day and one earlier.
    work("blocked"),
    work("blocked", { placementId: "late", start: "15:00" }),
    work("ahead", { date: "2026-10-18", displayDate: "2026-10-18" }),
    work("ahead", { date: "2026-10-18", placementId: "early", start: "08:00" }),
    work("elsewhere", { displayDate: "2026-10-16", start: "09:00" }),
  ];
  const events = [timed("deadline", { marker: true }), timed("holiday"), timed("dentist", { start: "10:00" }), timed("tomorrow", { date: "2026-10-16" })];
  const keys = (r: ReturnType<typeof upcomingDayRows>) => ({ allDay: r.allDay.map((t) => t.key), atTimes: r.atTimes.map((e) => e.item.key), work: r.work.map((w) => w.key) });

  it("lists only what is scheduled: all-day items and markers, then timed items and Time blocks by start", () => {
    expect(keys(upcomingDayRows(THU, items, events, false))).toEqual({ allDay: ["holiday", "deadline"], atTimes: ["ahead", "dentist", "blocked"], work: [] });
  });

  it("is empty for a day holding only work with no hour", () => {
    expect(keys(upcomingDayRows(THU, [work("unblocked")], [], false))).toEqual({ allDay: [], atTimes: [], work: [] });
  });

  it("also lists, on a Module's Calendar, the day's work that no block already says", () => {
    expect(keys(upcomingDayRows(THU, items, events, true))).toEqual({ allDay: ["holiday", "deadline"], atTimes: ["ahead", "dentist", "blocked"], work: ["unblocked"] });
  });
});
