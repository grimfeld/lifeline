// @vitest-environment jsdom
// The Work types carry the Parts kit (ADR 0074), whose UI imports need a DOM.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { documentsTable, formatHuman, initApps, invokeCommand } from "@lifeline/core";
import { playlistTypeDef, workTypeDefs } from "./types";
import { cinemaCommands } from "./commands";
import { addWork, allWorks, patchWork } from "./data/repo";
import { cinemaParts } from "./parts";

initApps([{ id: "cinema", title: "Cinema", types: [...workTypeDefs, playlistTypeDef, ...cinemaParts.typeDefs], screens: [], cards: [], commands: [] }]);

const run = (args: Record<string, unknown>) => invokeCommand(cinemaCommands.find((c) => c.id === "cinema.set-days")!, args);
const get = async (id: string) => (await allWorks()).find((w) => w.id === id)!;
const days = async (id: string) => {
  const w = await get(id);
  return [w.startedOn, w.finishedOn];
};
/** A film watched from 1 to 10 March 2026. */
const doneWork = async () => {
  const id = await addWork({ medium: "movie", title: "Dune", reason: "" });
  await patchWork(await get(id), { engagement: "DONE", startedOn: "2026-03-01", finishedOn: "2026-03-10" });
  return id;
};

beforeEach(async () => {
  await documentsTable().clear();
});

describe("cinema.set-days", () => {
  it("sets the days given and keeps the ones left out, never moving the Shelf", async () => {
    const id = await doneWork();
    const { message } = await run({ work: "Dune", startedOn: "2026-02-20" });
    expect(await days(id)).toEqual(["2026-02-20", "2026-03-10"]);
    expect((await get(id)).engagement).toBe("DONE");
    expect(message).toBe("Dune: Started 2026-02-20");
  });

  it("clears only the days named in clear", async () => {
    const id = await doneWork();
    await run({ work: id, clear: ["finishedOn"] });
    expect(await days(id)).toEqual(["2026-03-01", ""]);
    expect((await get(id)).engagement).toBe("DONE");
  });

  it("refuses a day still to come, Finished before Started and Started after Finished, changing nothing", async () => {
    const id = await doneWork();
    await expect(run({ work: id, finishedOn: "2999-01-01" })).rejects.toThrow("A day still to come can't be picked. Nothing was changed.");
    await expect(run({ work: id, finishedOn: "2026-02-28" })).rejects.toThrow(`Finished can't be before Started (${formatHuman("2026-03-01")}). Nothing was changed.`);
    await expect(run({ work: id, startedOn: "2026-03-11" })).rejects.toThrow(`Started can't be after Finished (${formatHuman("2026-03-10")}). Nothing was changed.`);
    expect(await days(id)).toEqual(["2026-03-01", "2026-03-10"]);
  });

  it("refuses a day that doesn't apply to the work, saying which Shelf it needs", async () => {
    const id = await addWork({ medium: "movie", title: "Dune", reason: "" });
    await expect(run({ work: id, startedOn: "2026-03-01" })).rejects.toThrow("“Dune” is To watch: a Started day needs In progress, Done or Dropped. Nothing was changed.");
    await patchWork(await get(id), { engagement: "IN_PROGRESS", startedOn: "2026-03-01" });
    await expect(run({ work: id, finishedOn: "2026-03-05" })).rejects.toThrow("“Dune” is In progress: a Finished day needs Done. Nothing was changed.");
    expect((await get(id)).finishedOn).toBe("");
  });

  it("refuses a call that sets and clears nothing, and a day both given and cleared", async () => {
    const id = await doneWork();
    await expect(run({ work: id })).rejects.toThrow("Give a day to set or name one in clear; nothing was changed");
    await expect(run({ work: id, startedOn: "2026-02-01", clear: ["startedOn"] })).rejects.toThrow("Clear: Started is both given and cleared; nothing was changed");
    expect(await days(id)).toEqual(["2026-03-01", "2026-03-10"]);
  });

  it("takes no Acquired day: the medium keeps no copies", () => {
    const keys = cinemaCommands.find((c) => c.id === "cinema.set-days")!.args!.map((a) => a.key);
    expect(keys).toEqual(["work", "startedOn", "finishedOn", "clear"]);
  });
});
