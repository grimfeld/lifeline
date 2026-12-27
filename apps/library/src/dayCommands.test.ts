// @vitest-environment jsdom
// The Work types carry the Parts kit (ADR 0074), whose UI imports need a DOM.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { documentsTable, initApps, invokeCommand } from "@lifeline/core";
import { workTypeDefs } from "./types";
import { libraryStateCommands } from "./stateCommands";
import { addWork, allWorks, patchWork } from "./data/repo";
import { libraryParts } from "./parts";

initApps([{ id: "library", title: "Library", types: [...workTypeDefs, ...libraryParts.typeDefs], screens: [], cards: [], commands: [] }]);

const run = (args: Record<string, unknown>) => invokeCommand(libraryStateCommands.find((c) => c.id === "library.set-part-day")!, args);
const get = async (id: string) => (await allWorks()).find((w) => w.id === id)!;

beforeEach(async () => {
  await documentsTable().clear();
});

describe("library.set-part-day", () => {
  it("gives a Chapter covered by the catch-up a day of its own", async () => {
    const id = await addWork({ medium: "book", title: "Dune", acquisition: "OWNED", reason: "" });
    await patchWork(await get(id), { partCount: 10 });
    await libraryParts.catchUp(await get(id), { group: 0, number: 4 });
    const { message } = await run({ work: "Dune", part: 2, readOn: "2026-03-05" });
    expect(await libraryParts.partsOf(id)).toMatchObject([{ group: 0, number: 2, readOn: "2026-03-05" }]);
    expect(message).toBe("Dune: Chapter 2 read 2026-03-05");
  });

  it("ignores the group of a work whose numbering runs on, and offers Done on the last Part", async () => {
    const id = await addWork({ medium: "manga", title: "Akira", acquisition: "OWNED", reason: "" });
    await patchWork(await get(id), { size: 1 });
    const { message } = await run({ work: id, group: 3, part: 1, readOn: "2026-03-05" });
    expect(await libraryParts.partsOf(id)).toMatchObject([{ group: 0, number: 1 }]);
    expect((await get(id)).engagement).toBe("IN_PROGRESS");
    expect(message).toBe("Akira: Chapter 1 read 2026-03-05 · started · that was the last one — offer to mark it done");
  });
});
