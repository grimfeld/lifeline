// @vitest-environment jsdom
import { CALENDAR_VIEWS } from "@lifeline/core";
import { beforeEach, describe, expect, it } from "vitest";
import { calendarView, openingView, remember } from "./calendarOpening";

// Which view the Calendar opens on (ADR 0152): a fresh device's, the one it
// last showed, or the one a link names; a phone that remembered a view before
// the Calendar opened on Day opens on Day once.

const ALL = CALENDAR_VIEWS.map((v) => v.id);

beforeEach(() => localStorage.clear());

describe("a fresh device", () => {
  it("opens on Day on a phone and Week on a desk", () => {
    expect(openingView("general", true)).toBe("day");
    expect(openingView("general", false)).toBe("week");
  });
});

describe("a remembering device", () => {
  it("opens a desk on the view it last showed", () => {
    remember("general", "month", false);
    expect(openingView("general", false)).toBe("month");
  });

  it("opens a phone on the view it last showed, once it has opened on Day", () => {
    remember("general", "day", true);
    remember("general", "month", true);
    expect(openingView("general", true)).toBe("month");
  });
});

describe("a phone that remembered a view before it opened on Day", () => {
  beforeEach(() => localStorage.setItem("lifeline:calendar-view:general", "upcoming"));

  it("opens on Day once, then remembers as before", () => {
    expect(openingView("general", true)).toBe("day");
    remember("general", "day", true);
    remember("general", "upcoming", true);
    expect(openingView("general", true)).toBe("upcoming");
  });

  it("keeps a desk's view as it was", () => {
    expect(openingView("general", false)).toBe("upcoming");
  });

  it("keeps House's view as it was", () => {
    localStorage.setItem("lifeline:calendar-view:house", "month");
    expect(openingView("house", true)).toBe("month");
  });
});

describe("a link naming a view", () => {
  it("opens that view whatever the device remembers", () => {
    remember("general", "month", false);
    expect(calendarView("3day", "general", false, ALL)).toBe("3day");
    expect(calendarView("week", "general", true, ALL)).toBe("week");
  });

  it("opens the remembered view when it names none, or one the Calendar doesn't offer", () => {
    remember("general", "month", false);
    expect(calendarView(null, "general", false, ALL)).toBe("month");
    expect(calendarView("nonsense", "general", false, ALL)).toBe("month");
    expect(calendarView("week", "house", false, ["upcoming", "month"])).toBe("upcoming");
  });
});
