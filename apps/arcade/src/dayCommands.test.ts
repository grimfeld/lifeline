// @vitest-environment jsdom
// The Work types carry the Parts kit (ADR 0074), whose UI imports need a DOM.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { documentsTable, formatHuman, initApps, invokeCommand, todayStr } from "@lifeline/core";
import { workTypeDefs } from "./types";
import { arcadeCommands } from "./commands";
import { addWork, allWorks, patchWork } from "./data/repo";

initApps([{ id: "arcade", title: "Arcade", types: workTypeDefs, screens: [], cards: [], commands: [] }]);

const command = (id: string) => arcadeCommands.find((c) => c.id === id)!;
const run = (id: string, args: Record<string, unknown>) => invokeCommand(command(id), args);
const get = async (id: string) => (await allWorks()).find((w) => w.id === id)!;
/** A game playing since 1 March 2026. */
const watching = async () => {
  const id = await addWork({ medium: "game", title: "Tetris", acquisition: "WANTED", reason: "" });
  await patchWork(await get(id), { engagement: "IN_PROGRESS", startedOn: "2026-03-01" });
  return id;
};

beforeEach(async () => {
  await documentsTable().clear();
});

describe("arcade.mark-finished", () => {
  it("finishes the work on the day given", async () => {
    const id = await watching();
    const { message } = await run("arcade.mark-finished", { work: "Tetris", finishedOn: "2026-03-05" });
    expect(await get(id)).toMatchObject({ engagement: "DONE", finishedOn: "2026-03-05" });
    expect(message).toBe("Tetris: Played 2026-03-05");
  });

  it("finishes it today when the day is left out", async () => {
    const id = await watching();
    const { message } = await run("arcade.mark-finished", { work: "Tetris" });
    expect((await get(id)).finishedOn).toBe(todayStr());
    expect(message).toBe("Tetris: Played");
  });

  it("refuses a day still to come and a day before Started, changing nothing", async () => {
    const id = await watching();
    await expect(run("arcade.mark-finished", { work: id, finishedOn: "2999-01-01" })).rejects.toThrow("A day still to come can't be picked. Nothing was changed.");
    await expect(run("arcade.mark-finished", { work: id, finishedOn: "2026-02-28" })).rejects.toThrow(`Finished can't be before Started (${formatHuman("2026-03-01")}). Nothing was changed.`);
    expect(await get(id)).toMatchObject({ engagement: "IN_PROGRESS", finishedOn: "" });
  });

  it("finishes a game never started, and refuses one already Played", async () => {
    const id = await addWork({ medium: "game", title: "Tetris", acquisition: "WANTED", reason: "" });
    await run("arcade.mark-finished", { work: id, finishedOn: "2026-03-05" });
    expect(await get(id)).toMatchObject({ engagement: "DONE", startedOn: "", finishedOn: "2026-03-05" });
    await expect(run("arcade.mark-finished", { work: id, finishedOn: "2026-03-06" })).rejects.toThrow("“Tetris” is already Played; tell the user — nothing was changed");
    expect((await get(id)).finishedOn).toBe("2026-03-05");
  });
});
