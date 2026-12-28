import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { addDays, documentsOf, documentsTable, getDocument, initApps, invokeCommand, todayStr } from "@lifeline/core";
import { choresApp } from "./index";
import { choreCommands } from "./commands";
import { addChore, completeChore, lastDoneMap, allCompletions } from "./data/repo";
import { dueDate } from "./domain/schedule";
import type { Chore, Completion } from "./domain/types";

// Open the local database once with the Chores App's types (no sync started).
initApps([choresApp]);
afterEach(async () => {
  await documentsTable().clear();
});

describe("Add chore, headless", () => {
  it("returns the chore it made, so a Macro's later step can take it", async () => {
    const add = choreCommands.find((c) => c.id === "chores.add")!;
    expect(add.returnsDocument).toBe(true);
    const result = await invokeCommand(add, { title: "Water the plants", schedule: { kind: "weekly", weekdays: [6] } });
    expect(result.id).toBeDefined();
    expect((await getDocument(result.id!))?.title).toBe("Water the plants");
  });
});

describe("Move a chore's tick, headless", () => {
  const move = choreCommands.find((c) => c.id === "chores.move-tick")!;
  const today = todayStr();
  const yesterday = addDays(today, -1);

  async function tickedToday(title = "Water the plants") {
    const id = await addChore({ title, tags: [], schedule: { kind: "interval", days: 7 }, anchorDate: today });
    await completeChore(id, today);
    return id;
  }
  const ticks = async () => (await documentsOf<Completion>("chore_completion")).map((c) => c.doneOn).sort();

  it("is for Claude and Macros only: headless, returning the Chore", () => {
    expect([!!move.invoke, !!move.dialog, !!move.run, move.returnsDocument]).toEqual([true, false, false, true]);
  });

  it("moves the named Chore's tick to another day, keeping its record", async () => {
    const id = await tickedToday();
    const [before] = await documentsOf<Completion>("chore_completion");
    const result = await invokeCommand(move, { chore: "Water the plants", from: today, to: yesterday });
    expect(result.id).toBe(id);
    const [after] = await documentsOf<Completion>("chore_completion");
    expect([after!.id, after!.doneOn, after!.recordedAt]).toEqual([before!.id, yesterday, before!.recordedAt]);
  });

  it("an every-7-days Chore made and ticked today, moved to yesterday, is next due 7 days after yesterday", async () => {
    const id = await tickedToday();
    await invokeCommand(move, { chore: id, from: today, to: yesterday });
    const chore = (await getDocument<Chore>(id))!;
    expect(chore.anchorDate).toBe(yesterday);
    expect(dueDate(chore, lastDoneMap(await allCompletions()).get(id) ?? null)).toBe(addDays(yesterday, 7));
  });

  it("refuses a day the Chore already has a tick on, and changes nothing", async () => {
    const id = await tickedToday();
    await completeChore(id, yesterday);
    await expect(invokeCommand(move, { chore: id, from: today, to: yesterday })).rejects.toThrow(/Already done on .*Nothing was changed/);
    expect(await ticks()).toEqual([yesterday, today]);
  });

  it("refuses a day still to come, and changes nothing", async () => {
    const id = await tickedToday();
    await expect(invokeCommand(move, { chore: id, from: today, to: addDays(today, 1) })).rejects.toThrow(/still to come/);
    expect(await ticks()).toEqual([today]);
  });

  it("refuses a day the Chore wasn't done on", async () => {
    const id = await tickedToday();
    await expect(invokeCommand(move, { chore: id, from: yesterday, to: addDays(today, -3) })).rejects.toThrow(/Not done on/);
  });
});
