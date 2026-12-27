import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, documentsOf, documentsTable, getDocument, initApps, putDocument, todayStr } from "@lifeline/core";
import { choresApp } from "../index";
import { addChore, completeChore, moveChoreTick, removeChoreTick, restoreChoreTick } from "./repo";
import type { Chore, Completion } from "../domain/types";

/** A write the store fails once (a crash partway through an operation): the next one it's asked to make of that kind. */
const crash = vi.hoisted(() => ({ next: null as null | "remove" | "patch-chore" | "patch-tick" }));
vi.mock("@lifeline/core", async (original) => {
  const core = await original<typeof import("@lifeline/core")>();
  const fail = (kind: NonNullable<typeof crash.next>) => {
    if (crash.next !== kind) return false;
    crash.next = null;
    return true;
  };
  return {
    ...core,
    removeDocument: (...args: Parameters<typeof core.removeDocument>) => (fail("remove") ? Promise.reject(new Error("crash")) : core.removeDocument(...args)),
    patchDocument: ((id: string, patch: unknown) => {
      const kind = patch && typeof patch === "object" && "doneOn" in patch ? "patch-tick" : "patch-chore";
      return fail(kind) ? Promise.reject(new Error("crash")) : (core.patchDocument as (id: string, patch: unknown) => Promise<unknown>)(id, patch);
    }) as typeof core.patchDocument,
  };
});

initApps([choresApp]);
afterEach(async () => {
  crash.next = null;
  await documentsTable().clear();
});

const today = todayStr();
const ticks = async () => (await documentsOf<Completion>("chore_completion")).map((c) => c.doneOn).sort();
const newChore = () => addChore({ title: "Mop", tags: [], schedule: { kind: "interval", days: 7 }, anchorDate: today });

describe("completeChore", () => {
  it("refuses a day still to come, and records nothing", async () => {
    const id = await newChore();
    await expect(completeChore(id, addDays(today, 1))).rejects.toThrow("A day still to come can't be picked.");
    expect(await ticks()).toEqual([]);
  });
});

describe("removeChoreTick", () => {
  it("removes the tick of one day, leaves the anchor, and Undo puts the same tick back", async () => {
    const id = await newChore();
    await completeChore(id, today);
    await completeChore(id, addDays(today, -2));
    const [before] = (await documentsOf<Completion>("chore_completion")).filter((c) => c.doneOn === today);
    const gone = await removeChoreTick(id, today);
    expect(await ticks()).toEqual([addDays(today, -2)]);
    expect((await getDocument<Chore>(id))!.anchorDate).toBe(today);
    await restoreChoreTick(gone);
    expect(await ticks()).toEqual([addDays(today, -2), today]);
    expect((await getDocument(before!.id))?.id).toBe(before!.id);
  });

  it("Undo puts nothing back on a day ticked again since", async () => {
    const id = await newChore();
    await completeChore(id, today);
    const gone = await removeChoreTick(id, today);
    await completeChore(id, today);
    await restoreChoreTick(gone);
    expect(await ticks()).toEqual([today]);
  });
});

describe("moveChoreTick", () => {
  it("refuses a tick the Chore doesn't have, naming the day, before anything else", async () => {
    const id = await newChore();
    await expect(moveChoreTick(id, addDays(today, -3), addDays(today, 1))).rejects.toThrow("A day still to come can't be picked.");
    await expect(moveChoreTick(id, addDays(today, -3), addDays(today, -4))).rejects.toThrow("Not done on");
  });

  for (const step of ["remove", "patch-chore", "patch-tick"] as const) {
    it(`finishes on a second try after a move stopped at its ${step} write`, async () => {
      const id = await newChore();
      await completeChore(id, today);
      // The same tick told twice on today (another device).
      const [tick] = await documentsOf<Completion>("chore_completion");
      await putDocument<Completion>({ type: "chore_completion", choreId: id, doneOn: today, recordedAt: tick!.recordedAt } as Completion);
      const yesterday = addDays(today, -1);
      crash.next = step;
      await expect(moveChoreTick(id, today, yesterday)).rejects.toThrow("crash");
      await moveChoreTick(id, today, yesterday);
      expect(await ticks()).toEqual([yesterday]);
      expect((await getDocument<Chore>(id))!.anchorDate).toBe(yesterday);
    });
  }
});
