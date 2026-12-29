import { describe, expect, it } from "vitest";
import { pickTab } from "@lifeline/editor";
import { marginTabs } from "./margin";

describe("the margin's Sheet, below the desk's width", () => {
  it("has the four tabs in the margin's order on a Day, Links first", () => {
    expect(marginTabs(true)).toEqual(["links", "calendar", "reviews", "on-this-day"]);
  });

  it("has no Links on a date with no Day: nothing to link from", () => {
    expect(marginTabs(false)).toEqual(["calendar", "reviews", "on-this-day"]);
  });

  it("keeps the tab picked while the date has it", () => {
    expect(pickTab(marginTabs(true), "reviews")).toBe("reviews");
    expect(pickTab(marginTabs(false), "on-this-day")).toBe("on-this-day");
  });

  it("falls back from Links to the calendar on a date with no Day", () => {
    expect(pickTab(marginTabs(false), "links")).toBe("calendar");
    expect(pickTab(marginTabs(true), "links")).toBe("links");
  });

  it("ends with Reports beside a review, in the column's order, with Links only once its review is started", () => {
    expect(marginTabs(true, "period")).toEqual(["links", "calendar", "reviews", "on-this-day", "reports"]);
    expect(marginTabs(false, "period")).toEqual(["calendar", "reviews", "on-this-day", "reports"]);
  });

  it("has no Reports beside a Day, and keeps a review's Reports picked from one review to the next", () => {
    expect(marginTabs(true, "day")).not.toContain("reports");
    expect(pickTab(marginTabs(true), "reports")).toBe("links");
    expect(pickTab(marginTabs(false, "period"), "reports")).toBe("reports");
  });
});
