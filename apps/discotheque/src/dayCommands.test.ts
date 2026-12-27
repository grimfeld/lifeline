// @vitest-environment jsdom
// The Work types carry the Parts kit (ADR 0074), whose UI imports need a DOM.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { documentsTable, formatHuman, initApps, invokeCommand, todayStr } from "@lifeline/core";
import { playlistTypeDef, workTypeDefs } from "./types";
import { discothequeCommands } from "./commands";
import { addWork, allWorks, patchWork } from "./data/repo";
import { discothequeParts } from "./parts";

initApps([{ id: "discotheque", title: "Discotheque", types: [...workTypeDefs, playlistTypeDef, ...discothequeParts.typeDefs], screens: [], cards: [], commands: [] }]);

const command = (id: string) => discothequeCommands.find((c) => c.id === id)!;
const run = (id: string, args: Record<string, unknown>) => invokeCommand(command(id), args);
const get = async (id: string) => (await allWorks()).find((w) => w.id === id)!;
/** An album listened to since 1 March 2026. */
const watching = async () => {
  const id = await addWork({ medium: "music", title: "Blue", reason: "" });
  await patchWork(await get(id), { engagement: "IN_PROGRESS", startedOn: "2026-03-01" });
  return id;
};

beforeEach(async () => {
  await documentsTable().clear();
});

describe("discotheque.mark-listened with a day", () => {
  it("finishes the work on the day given", async () => {
    const id = await watching();
    const { message } = await run("discotheque.mark-listened", { work: "Blue", finishedOn: "2026-03-05" });
    expect(await get(id)).toMatchObject({ engagement: "DONE", finishedOn: "2026-03-05" });
    expect(message).toBe("Blue: Listened 2026-03-05");
  });

  it("finishes it today when the day is left out", async () => {
    const id = await watching();
    const { message } = await run("discotheque.mark-listened", { work: "Blue" });
    expect((await get(id)).finishedOn).toBe(todayStr());
    expect(message).toBe("Blue: Listened");
  });

  it("refuses a day still to come and a day before Started, changing nothing", async () => {
    const id = await watching();
    await expect(run("discotheque.mark-listened", { work: id, finishedOn: "2999-01-01" })).rejects.toThrow("A day still to come can't be picked. Nothing was changed.");
    await expect(run("discotheque.mark-listened", { work: id, finishedOn: "2026-02-28", rating: 4 })).rejects.toThrow(`Finished can't be before Started (${formatHuman("2026-03-01")}). Nothing was changed.`);
    expect(await get(id)).toMatchObject({ engagement: "IN_PROGRESS", finishedOn: "", rating: 0 });
  });
});

describe("discotheque.set-part-day", () => {
  it("marks a Track heard on the day", async () => {
    const id = await addWork({ medium: "music", title: "Blue", reason: "" });
    const { message } = await run("discotheque.set-part-day", { work: "Blue", part: 3, readOn: "2026-03-05" });
    expect(await discothequeParts.partsOf(id)).toMatchObject([{ group: 0, number: 3, readOn: "2026-03-05" }]);
    expect(message).toBe("Blue: Track 3 heard 2026-03-05 · started");
  });
});
