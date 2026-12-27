import { describe, expect, it } from "vitest";
import { formatHuman } from "@lifeline/core";
import { checkTickMove, isDoneOn, tickOn, ticksOf, uniqueCompletions } from "./completions";
import type { Completion } from "./types";

function done(choreId: string, doneOn: string, id: string, recordedAt = `${doneOn}T10:00:00.000Z`): Completion {
  return { id, type: "chore_completion", title: "", tags: [], folder: "", createdAt: doneOn, choreId, doneOn, recordedAt, updatedAt: "", deleted: 0 };
}

describe("uniqueCompletions", () => {
  it("keeps one completion per chore per day — the earliest recorded", () => {
    const all = [
      done("a", "2026-08-12", "second", "2026-08-12T18:00:00.000Z"),
      done("a", "2026-08-12", "first", "2026-08-12T09:00:00.000Z"),
      done("a", "2026-08-12", "third", "2026-08-12T21:00:00.000Z"),
      done("b", "2026-08-12", "b1"),
      done("a", "2026-08-13", "a-next"),
    ];
    expect(uniqueCompletions(all).map((c) => c.id)).toEqual(["first", "b1", "a-next"]);
  });

  it("breaks a recordedAt tie by id, deterministically", () => {
    const all = [done("a", "2026-08-12", "z"), done("a", "2026-08-12", "b")];
    expect(uniqueCompletions(all).map((c) => c.id)).toEqual(["b"]);
    expect(uniqueCompletions(all.reverse()).map((c) => c.id)).toEqual(["b"]);
  });

  it("leaves an already-clean list untouched, in order", () => {
    const all = [done("a", "2026-08-12", "1"), done("a", "2026-08-13", "2")];
    expect(uniqueCompletions(all)).toEqual(all);
  });
});

describe("isDoneOn", () => {
  const all = [done("a", "2026-08-12", "1")];
  it("is true on the day and false otherwise", () => {
    expect(isDoneOn(all, "a", "2026-08-12")).toBe(true);
    expect(isDoneOn(all, "a", "2026-08-13")).toBe(false);
    expect(isDoneOn(all, "b", "2026-08-12")).toBe(false);
  });
});

describe("ticksOf", () => {
  it("lists one Chore's ticks, newest first", () => {
    const all = [done("a", "2026-08-10", "1"), done("b", "2026-08-14", "2"), done("a", "2026-08-13", "3"), done("a", "2026-08-11", "4")];
    expect(ticksOf(all, "a").map((c) => c.doneOn)).toEqual(["2026-08-13", "2026-08-11", "2026-08-10"]);
  });
});

describe("checkTickMove", () => {
  const days = ["2026-08-12", "2026-08-10"];
  it("passes a move to a free day, today at the latest", () => {
    expect(() => checkTickMove(days, "2026-08-12", "2026-08-11", "2026-08-12")).not.toThrow();
  });
  it("passes a move onto the tick's own day", () => {
    expect(() => checkTickMove(days, "2026-08-10", "2026-08-10", "2026-08-12")).not.toThrow();
  });
  it("refuses a day the Chore already has a tick on, naming it", () => {
    expect(() => checkTickMove(days, "2026-08-12", "2026-08-10", "2026-08-12")).toThrow(`Already done on ${formatHuman("2026-08-10")}`);
  });
  it("refuses a day still to come", () => {
    expect(() => checkTickMove(days, "2026-08-12", "2026-08-13", "2026-08-12")).toThrow("A day still to come can't be picked.");
  });
  it("refuses no day, and anything that isn't a day", () => {
    expect(() => checkTickMove(days, "2026-08-12", "", "2026-08-12")).toThrow("That isn't a day (YYYY-MM-DD).");
    expect(() => checkTickMove(days, "2026-08-12", "yesterday", "2026-08-12")).toThrow("That isn't a day (YYYY-MM-DD).");
  });
  it("refuses to move a tick the Chore doesn't have", () => {
    expect(() => checkTickMove(days, "2026-08-11", "2026-08-09", "2026-08-12")).toThrow(`Not done on ${formatHuman("2026-08-11")}`);
  });
});

describe("tickOn", () => {
  const tick = { id: "t1", type: "chore_completion", choreId: "c", doneOn: "2026-08-12", recordedAt: "2026-08-12T10:00:00Z" } as Completion;
  it("finds the tick of the day", () => {
    expect(tickOn([tick], "2026-08-12")).toBe(tick);
  });
  it("refuses a day without one, naming it", () => {
    expect(() => tickOn([tick], "2026-08-11")).toThrow(`Not done on ${formatHuman("2026-08-11")}.`);
  });
});
