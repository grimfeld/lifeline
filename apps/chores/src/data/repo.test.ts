import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { addDays, documentsOf, documentsTable, getDocument, initApps, todayStr } from "@lifeline/core";
import { choresApp } from "../index";
import { addChore, completeChore, removeChoreTick, restoreChoreTick } from "./repo";
import type { Chore, Completion } from "../domain/types";

initApps([choresApp]);
afterEach(async () => {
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
