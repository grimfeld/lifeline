// @vitest-environment jsdom
// The Work types carry the Parts kit (ADR 0074), whose UI imports need a DOM.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { documentsTable, formatHuman, initApps, invokeCommand, todayStr } from "@lifeline/core";
import { playlistTypeDef, workTypeDefs } from "./types";
import { cinemaCommands } from "./commands";
import { addWork, allWorks, patchWork } from "./data/repo";
import { cinemaParts } from "./parts";

initApps([{ id: "cinema", title: "Cinema", types: [...workTypeDefs, playlistTypeDef, ...cinemaParts.typeDefs], screens: [], cards: [], commands: [] }]);

const command = (id: string) => cinemaCommands.find((c) => c.id === id)!;
const run = (id: string, args: Record<string, unknown>) => invokeCommand(command(id), args);
const get = async (id: string) => (await allWorks()).find((w) => w.id === id)!;
/** A film watching since 1 March 2026. */
const watching = async () => {
  const id = await addWork({ medium: "movie", title: "Dune", reason: "" });
  await patchWork(await get(id), { engagement: "IN_PROGRESS", startedOn: "2026-03-01" });
  return id;
};

beforeEach(async () => {
  await documentsTable().clear();
});

describe("cinema.mark-watched with a day", () => {
  it("finishes the work on the day given", async () => {
    const id = await watching();
    const { message } = await run("cinema.mark-watched", { work: "Dune", finishedOn: "2026-03-05" });
    expect(await get(id)).toMatchObject({ engagement: "DONE", finishedOn: "2026-03-05" });
    expect(message).toBe("Dune: Watched 2026-03-05");
  });

  it("finishes it today when the day is left out", async () => {
    const id = await watching();
    const { message } = await run("cinema.mark-watched", { work: "Dune" });
    expect((await get(id)).finishedOn).toBe(todayStr());
    expect(message).toBe("Dune: Watched");
  });

  it("refuses a day still to come and a day before Started, changing nothing", async () => {
    const id = await watching();
    await expect(run("cinema.mark-watched", { work: id, finishedOn: "2999-01-01" })).rejects.toThrow("A day still to come can't be picked. Nothing was changed.");
    await expect(run("cinema.mark-watched", { work: id, finishedOn: "2026-02-28", rating: 4 })).rejects.toThrow(`Finished can't be before Started (${formatHuman("2026-03-01")}). Nothing was changed.`);
    expect(await get(id)).toMatchObject({ engagement: "IN_PROGRESS", finishedOn: "", rating: 0 });
  });
});

describe("cinema.set-part-day", () => {
  const show = () => addWork({ medium: "series", title: "Severance", reason: "" });
  const parts = async (id: string) => (await cinemaParts.partsOf(id)).map((p) => [p.group, p.number, p.readOn]).sort();
  const set = (args: Record<string, unknown>) => run("cinema.set-part-day", { work: "Severance", ...args });

  it("marks an unwatched Episode watched on the day, starting the work", async () => {
    const id = await show();
    const { message } = await set({ part: 2, readOn: "2026-03-05" });
    expect(await parts(id)).toEqual([[0, 2, "2026-03-05"]]);
    expect((await get(id)).engagement).toBe("IN_PROGRESS");
    expect(message).toBe("Severance: Episode 2 watched 2026-03-05 · started");
  });

  it("moves the day of a watched Episode, keeping its Marks", async () => {
    const id = await show();
    await set({ group: 1, part: 2, readOn: "2026-03-05" });
    await cinemaParts.patchPart(await get(id), { group: 1, number: 2 }, { liked: true });
    const { message } = await set({ group: 1, part: 2, readOn: "2026-03-02" });
    expect(await cinemaParts.partsOf(id)).toMatchObject([{ group: 1, number: 2, readOn: "2026-03-02", liked: true }]);
    expect(message).toBe("Severance: S1E2 watched 2026-03-02");
  });

  it("asks for the Season of a work that counts by Season", async () => {
    const id = await show();
    await set({ group: 1, part: 1, readOn: "2026-03-01" });
    await expect(set({ part: 2, readOn: "2026-03-05" })).rejects.toThrow("“Severance” numbers its episodes by season: say which in group. Nothing was changed.");
    expect(await parts(id)).toEqual([[1, 1, "2026-03-01"]]);
  });

  it("takes the Episodes with no Season into the first one when a Season is first named", async () => {
    const id = await show();
    await set({ part: 1, readOn: "2026-03-01" });
    await set({ group: 2, part: 1, readOn: "2026-03-05" });
    expect(await parts(id)).toEqual([[1, 1, "2026-03-01"], [2, 1, "2026-03-05"]]);
  });

  it("refuses a day still to come, a number that is none and a work without Parts, changing nothing", async () => {
    const id = await show();
    await expect(set({ part: 1, readOn: "2999-01-01" })).rejects.toThrow("A day still to come can't be picked. Nothing was changed.");
    await expect(set({ part: 0, readOn: "2026-03-01" })).rejects.toThrow("Episode: a whole number from 1; nothing was changed");
    await expect(set({ part: 1, group: -1, readOn: "2026-03-01" })).rejects.toThrow("Season: a whole number; nothing was changed");
    await expect(set({ part: 1 })).rejects.toThrow("Watched on");
    expect(await parts(id)).toEqual([]);
    expect((await get(id)).engagement).toBe("UNSTARTED");
    await addWork({ medium: "movie", title: "Dune", reason: "" });
    await expect(run("cinema.set-part-day", { work: "Dune", part: 1, readOn: "2026-03-01" })).rejects.toThrow("“Dune” has no parts; tell the user — nothing was changed");
  });
});
