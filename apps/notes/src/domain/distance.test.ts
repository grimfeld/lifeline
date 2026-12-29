import { describe, expect, it } from "vitest";
import { distanceHref, readAddress } from "./distance";

const TODAY = "2026-12-29";
const read = (search: string) => readAddress(new URLSearchParams(search), TODAY);

describe("readAddress", () => {
  it("opens Page on the date when there is no distance", () => {
    expect(read("d=2025-04-02")).toEqual({ distance: "page", date: "2025-04-02" });
  });

  it("opens Days on the date with z=days", () => {
    expect(read("d=2025-04-02&z=days")).toEqual({ distance: "days", date: "2025-04-02" });
  });

  it("opens Month on the date with z=month", () => {
    expect(read("d=2025-04-02&z=month")).toEqual({ distance: "month", date: "2025-04-02" });
  });

  it("opens Year on the date with z=year", () => {
    expect(read("d=2025-04-02&z=year")).toEqual({ distance: "year", date: "2025-04-02" });
  });

  it("opens Page for a distance it does not know", () => {
    expect(read("d=2025-04-02&z=weeks")).toEqual({ distance: "page", date: "2025-04-02" });
    expect(read("d=2025-04-02&z=")).toEqual({ distance: "page", date: "2025-04-02" });
  });

  it("opens today for no date or a date that is not a calendar day", () => {
    expect(read("")).toEqual({ distance: "page", date: TODAY });
    expect(read("z=days")).toEqual({ distance: "days", date: TODAY });
    expect(read("d=2025-02-30&z=days")).toEqual({ distance: "days", date: TODAY });
    expect(read("d=yesterday")).toEqual({ distance: "page", date: TODAY });
  });
});

describe("distanceHref", () => {
  it("writes Page as the Journal's own address, with no z", () => {
    expect(distanceHref("page", "2025-04-02", TODAY)).toBe("/app/journal?d=2025-04-02");
    expect(distanceHref("page", TODAY, TODAY)).toBe("/app/journal");
  });

  it("writes Days with z=days beside the date, and leaves out today's date", () => {
    expect(distanceHref("days", "2025-04-02", TODAY)).toBe("/app/journal?d=2025-04-02&z=days");
    expect(distanceHref("days", TODAY, TODAY)).toBe("/app/journal?z=days");
  });

  it("reads back what it writes", () => {
    for (const distance of ["page", "days", "month", "year"] as const) {
      for (const date of ["2025-04-02", TODAY]) {
        const href = distanceHref(distance, date, TODAY);
        expect(read(href.split("?")[1] ?? "")).toEqual({ distance, date });
      }
    }
  });
});
