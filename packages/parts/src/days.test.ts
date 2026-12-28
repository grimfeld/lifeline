import { describe, expect, it } from "vitest";
import { formatHuman } from "@lifeline/core";
import { correctWorkDay, correctWorkDays, refuseDayToCome, refuseDayToComeOrNone, workDayApplies, type WorkAcquisition } from "./days";
import type { Engagement } from "./shelf";

/** The shared rule for a work's days (ADR 0142): never after today, Finished never before Started, clearable. */

const TODAY = "2026-12-20";
const work = (p: { startedOn?: string; finishedOn?: string; acquiredOn?: string } = {}) => ({ startedOn: "", finishedOn: "", acquiredOn: "", ...p });

describe("correctWorkDay", () => {
  it("sets a day, and changes only that day", () => {
    expect(correctWorkDay(work({ startedOn: "2026-11-01", finishedOn: "2026-12-20" }), "finishedOn", "2026-12-10", TODAY)).toEqual({ finishedOn: "2026-12-10" });
    expect(correctWorkDay(work(), "startedOn", "2026-12-01", TODAY)).toEqual({ startedOn: "2026-12-01" });
    expect(correctWorkDay(work(), "acquiredOn", "2026-01-05", TODAY)).toEqual({ acquiredOn: "2026-01-05" });
  });

  it("accepts today, refuses a day still to come", () => {
    expect(correctWorkDay(work(), "finishedOn", TODAY, TODAY)).toEqual({ finishedOn: TODAY });
    for (const field of ["startedOn", "finishedOn", "acquiredOn"] as const) {
      expect(() => correctWorkDay(work(), field, "2026-12-21", TODAY)).toThrow("A day still to come can't be picked.");
    }
  });

  it("refuses a value that isn't a YYYY-MM-DD day, though it sorts before today", () => {
    for (const bad of ["0", "2026-1", "2026-1-05", "26-01-05", "yesterday", "2026-01-05T10:00"]) {
      expect(() => correctWorkDay(work(), "startedOn", bad, TODAY)).toThrow("isn't a day");
      expect(() => refuseDayToCome(bad, TODAY)).toThrow("isn't a day");
    }
    expect(() => refuseDayToCome("", TODAY)).not.toThrow();
  });

  it("refuses no day at all where a day must be there (a tick's, a completion's), as well as a day to come", () => {
    expect(() => refuseDayToComeOrNone("", TODAY)).toThrow("That isn't a day (YYYY-MM-DD).");
    expect(() => refuseDayToComeOrNone("yesterday", TODAY)).toThrow("That isn't a day (YYYY-MM-DD).");
    expect(() => refuseDayToComeOrNone("2026-12-21", TODAY)).toThrow("A day still to come can't be picked.");
    expect(() => refuseDayToComeOrNone(TODAY, TODAY)).not.toThrow();
  });

  it("refuses a Finished day before the Started day, naming it", () => {
    expect(() => correctWorkDay(work({ startedOn: "2026-11-10" }), "finishedOn", "2026-11-09", TODAY)).toThrow(
      `Finished can't be before Started (${formatHuman("2026-11-10")}).`,
    );
  });

  it("refuses a Started day after the Finished day, naming it", () => {
    expect(() => correctWorkDay(work({ startedOn: "2026-11-01", finishedOn: "2026-11-10" }), "startedOn", "2026-11-11", TODAY)).toThrow(
      `Started can't be after Finished (${formatHuman("2026-11-10")}).`,
    );
  });

  it("accepts the same day for both", () => {
    expect(correctWorkDay(work({ startedOn: "2026-11-10" }), "finishedOn", "2026-11-10", TODAY)).toEqual({ finishedOn: "2026-11-10" });
    expect(correctWorkDay(work({ finishedOn: "2026-11-10" }), "startedOn", "2026-11-10", TODAY)).toEqual({ startedOn: "2026-11-10" });
  });

  it("never compares with an empty other day", () => {
    expect(correctWorkDay(work({ finishedOn: "" }), "startedOn", "2026-12-01", TODAY)).toEqual({ startedOn: "2026-12-01" });
    expect(correctWorkDay(work({ startedOn: "" }), "finishedOn", "2020-01-01", TODAY)).toEqual({ finishedOn: "2020-01-01" });
  });

  it("Acquired is never compared with Started or Finished", () => {
    expect(correctWorkDay(work({ startedOn: "2026-11-01", finishedOn: "2026-11-02" }), "acquiredOn", "2026-12-01", TODAY)).toEqual({ acquiredOn: "2026-12-01" });
  });

  it("clears any day, whatever the other holds", () => {
    expect(correctWorkDay(work({ startedOn: "2026-11-01", finishedOn: "2026-11-10" }), "startedOn", "", TODAY)).toEqual({ startedOn: "" });
    expect(correctWorkDay(work({ startedOn: "2026-11-01", finishedOn: "2026-11-10" }), "finishedOn", "", TODAY)).toEqual({ finishedOn: "" });
    expect(correctWorkDay(work({ acquiredOn: "2026-11-01" }), "acquiredOn", "", TODAY)).toEqual({ acquiredOn: "" });
  });
});

describe("correctWorkDays", () => {
  it("sets and clears several days at once, as one patch", () => {
    expect(correctWorkDays(work({ startedOn: "2026-11-01", acquiredOn: "2026-10-01" }), { finishedOn: "2026-11-05", acquiredOn: "" }, TODAY)).toEqual({ finishedOn: "2026-11-05", acquiredOn: "" });
  });

  it("judges each day against the other as it will stand, so both can move past each other", () => {
    const read = work({ startedOn: "2026-11-01", finishedOn: "2026-11-05" });
    expect(correctWorkDays(read, { startedOn: "2026-11-20", finishedOn: "2026-11-25" }, TODAY)).toEqual({ startedOn: "2026-11-20", finishedOn: "2026-11-25" });
    expect(correctWorkDays(read, { startedOn: "2026-11-08", finishedOn: "" }, TODAY)).toEqual({ startedOn: "2026-11-08", finishedOn: "" });
  });

  it("refuses the whole change when one day breaks the rule", () => {
    expect(() => correctWorkDays(work({ startedOn: "2026-11-10" }), { acquiredOn: "2026-01-01", finishedOn: "2026-11-09" }, TODAY)).toThrow(`Finished can't be before Started (${formatHuman("2026-11-10")}).`);
    expect(() => correctWorkDays(work(), { startedOn: "2026-11-10", finishedOn: "2026-11-09" }, TODAY)).toThrow(/Started can't be after Finished/);
    expect(() => correctWorkDays(work(), { startedOn: "2026-12-21" }, TODAY)).toThrow("A day still to come can't be picked.");
  });
});

describe("workDayApplies", () => {
  const w = (engagement: Engagement, p: { startedOn?: string; finishedOn?: string; acquiredOn?: string; acquisition?: WorkAcquisition } = {}) => ({ engagement, ...work(p), acquisition: p.acquisition });

  it("Started applies to a work in progress, done or dropped, not one still to start", () => {
    expect((["IN_PROGRESS", "DONE", "ABANDONED"] as const).map((e) => workDayApplies(w(e), "startedOn"))).toEqual([true, true, true]);
    expect(workDayApplies(w("UNSTARTED"), "startedOn")).toBe(false);
  });

  it("Finished applies to a done work only", () => {
    expect((["UNSTARTED", "IN_PROGRESS", "DONE", "ABANDONED"] as const).map((e) => workDayApplies(w(e), "finishedOn"))).toEqual([false, false, true, false]);
  });

  it("Acquired applies to a work owned, borrowed or gone; never without an Acquisition", () => {
    expect((["WANTED", "OWNED", "BORROWED", "GONE"] as const).map((acquisition) => workDayApplies(w("UNSTARTED", { acquisition }), "acquiredOn"))).toEqual([false, true, true, true]);
    expect(workDayApplies(w("DONE"), "acquiredOn")).toBe(false);
  });

  it("a day the work already carries shows, whatever its Shelf", () => {
    expect(workDayApplies(w("UNSTARTED", { startedOn: "2026-01-01" }), "startedOn")).toBe(true);
    expect(workDayApplies(w("IN_PROGRESS", { finishedOn: "2026-01-01" }), "finishedOn")).toBe(true);
    expect(workDayApplies(w("UNSTARTED", { acquiredOn: "2026-01-01", acquisition: "WANTED" }), "acquiredOn")).toBe(true);
  });
});
