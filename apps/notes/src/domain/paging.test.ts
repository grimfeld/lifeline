import { describe, expect, it } from "vitest";
import { dayTo, pageTo, pagingStep } from "./paging";
import { DAILY_TEMPLATE } from "./types";

const key = (k: string, mods: { altKey?: boolean; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; defaultPrevented?: boolean } = {}) => ({
  key: k,
  altKey: false,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  defaultPrevented: false,
  ...mods,
});

describe("pagingStep", () => {
  it("reads Alt+←/→ as one step and Alt+Shift+←/→ as a skip to the next written page", () => {
    expect(pagingStep(key("ArrowLeft", { altKey: true }))).toEqual({ by: -1, skip: false });
    expect(pagingStep(key("ArrowRight", { altKey: true }))).toEqual({ by: 1, skip: false });
    expect(pagingStep(key("ArrowLeft", { altKey: true, shiftKey: true }))).toEqual({ by: -1, skip: true });
    expect(pagingStep(key("ArrowRight", { altKey: true, shiftKey: true }))).toEqual({ by: 1, skip: true });
  });

  it("leaves every other key alone", () => {
    expect(pagingStep(key("ArrowLeft"))).toBeUndefined();
    expect(pagingStep(key("ArrowUp", { altKey: true }))).toBeUndefined();
    expect(pagingStep(key("ArrowLeft", { altKey: true, ctrlKey: true }))).toBeUndefined();
    expect(pagingStep(key("ArrowRight", { altKey: true, metaKey: true }))).toBeUndefined();
    expect(pagingStep(key("ArrowRight", { altKey: true, defaultPrevented: true }))).toBeUndefined();
  });
});

const notes = [
  { type: "daily", title: "2023-02-04", body: "Rain." },
  { type: "daily", title: "2023-02-20", body: DAILY_TEMPLATE },
  { type: "daily", title: "2023-03-13", body: "Sun." },
  { type: "month", title: "2022-11", body: "" },
  { type: "month", title: "2023-05", body: "" },
  { type: "week", title: "2023-W05", body: "" },
];

describe("dayTo", () => {
  it.each(["page", "days"] as const)("at %s, moves by a day with Alt+arrows and to the nearest written Day with Alt+Shift", (distance) => {
    const step = (k: string, shiftKey: boolean) => dayTo(notes, distance, "2023-03-01", pagingStep(key(k, { altKey: true, shiftKey }))!);
    expect(step("ArrowLeft", false)).toBe("2023-02-28");
    expect(step("ArrowRight", false)).toBe("2023-03-02");
    expect(step("ArrowLeft", true)).toBe("2023-02-04");
    expect(step("ArrowRight", true)).toBe("2023-03-13");
  });
});

describe("dayTo at Month", () => {
  const step = (date: string, k: string, shiftKey = false) => dayTo(notes, "month", date, pagingStep(key(k, { altKey: true, shiftKey }))!);

  it("moves by a month with Alt+arrows, to the same day of the month", () => {
    expect(step("2023-03-13", "ArrowLeft")).toBe("2023-02-13");
    expect(step("2023-03-13", "ArrowRight")).toBe("2023-04-13");
    expect(step("2023-12-05", "ArrowRight")).toBe("2024-01-05");
    expect(step("2023-01-05", "ArrowLeft")).toBe("2022-12-05");
  });

  it("keeps to the last day of a shorter month", () => {
    expect(step("2023-03-31", "ArrowLeft")).toBe("2023-02-28");
    expect(step("2024-01-31", "ArrowRight")).toBe("2024-02-29");
    expect(step("2023-05-31", "ArrowRight")).toBe("2023-06-30");
  });

  it("still goes to the nearest written Day with Alt+Shift+arrows", () => {
    expect(step("2023-03-01", "ArrowLeft", true)).toBe("2023-02-04");
    expect(step("2023-03-01", "ArrowRight", true)).toBe("2023-03-13");
  });
});

describe("dayTo at Year", () => {
  const step = (date: string, k: string, shiftKey = false) => dayTo(notes, "year", date, pagingStep(key(k, { altKey: true, shiftKey }))!);

  it("moves by a year with Alt+arrows, to the same day of the year", () => {
    expect(step("2023-03-13", "ArrowLeft")).toBe("2022-03-13");
    expect(step("2023-03-13", "ArrowRight")).toBe("2024-03-13");
    expect(step("2023-12-31", "ArrowRight")).toBe("2024-12-31");
  });

  it("keeps to 28 February from the 29th of a leap year", () => {
    expect(step("2024-02-29", "ArrowRight")).toBe("2025-02-28");
    expect(step("2024-02-29", "ArrowLeft")).toBe("2023-02-28");
  });

  it("still goes to the nearest written Day with Alt+Shift+arrows", () => {
    expect(step("2023-03-01", "ArrowLeft", true)).toBe("2023-02-04");
    expect(step("2023-03-01", "ArrowRight", true)).toBe("2023-03-13");
  });
});

describe("pageTo", () => {
  it("steps a Day by one calendar day, written or not", () => {
    expect(pageTo(notes, "2023-03-01", { by: -1, skip: false })).toBe("2023-02-28");
    expect(pageTo(notes, "2023-12-31", { by: 1, skip: false })).toBe("2024-01-01");
  });

  it("skips from a Day to the nearest written Day, past Template-only ones", () => {
    expect(pageTo(notes, "2023-03-01", { by: -1, skip: true })).toBe("2023-02-04");
    expect(pageTo(notes, "2023-02-10", { by: 1, skip: true })).toBe("2023-03-13");
  });

  it("steps a period by one of its kind", () => {
    expect(pageTo(notes, "2023-01", { by: -1, skip: false })).toBe("2022-12");
    expect(pageTo(notes, "2023-W01", { by: -1, skip: false })).toBe("2022-W52");
    expect(pageTo(notes, "2023-Q4", { by: 1, skip: false })).toBe("2024-Q1");
    expect(pageTo(notes, "2023", { by: 1, skip: false })).toBe("2024");
  });

  it("skips from a period to the nearest of its kind with a review", () => {
    expect(pageTo(notes, "2023-02", { by: -1, skip: true })).toBe("2022-11");
    expect(pageTo(notes, "2023-02", { by: 1, skip: true })).toBe("2023-05");
    expect(pageTo(notes, "2023-W09", { by: -1, skip: true })).toBe("2023-W05");
  });

  it("goes nowhere when there is nothing written that way", () => {
    expect(pageTo(notes, "2023-04-01", { by: 1, skip: true })).toBeUndefined();
    expect(pageTo(notes, "2023-01-01", { by: -1, skip: true })).toBeUndefined();
    expect(pageTo(notes, "2023-06", { by: 1, skip: true })).toBeUndefined();
    expect(pageTo(notes, "2023-Q2", { by: -1, skip: true })).toBeUndefined();
  });

  it("goes nowhere from what is neither a date nor a period", () => {
    expect(pageTo(notes, "soon", { by: 1, skip: false })).toBeUndefined();
  });
});
