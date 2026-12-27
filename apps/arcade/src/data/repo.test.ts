import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { documentsTable, getDocument, initApps, patchDocument } from "@lifeline/core";
import { workTypeDefs } from "../types";
import type { Work } from "../domain/types";
import { addWork, correctDay, normalize, patchWork } from "./repo";

initApps([{ id: "arcade", title: "Arcade", types: workTypeDefs, screens: [], cards: [], commands: [] }]);

const work = async (id: string) => normalize((await getDocument<Work>(id))!);

beforeEach(async () => {
  await documentsTable().clear();
});

describe("patchWork", () => {
  it("writes only the patched fields, never reverting what changed since the copy was read (CR-51)", async () => {
    const id = await addWork({ medium: "game", title: "Tetris", acquisition: "WANTED", reason: "" });
    const stale = await work(id);
    await patchDocument(id, { acquisition: "OWNED", reason: "a friend's pick" });
    await patchWork(stale, { year: 1984, coverUrl: "https://covers/x.jpg" });
    const now = await work(id);
    expect([now.year, now.coverUrl, now.acquisition, now.reason]).toEqual([1984, "https://covers/x.jpg", "OWNED", "a friend's pick"]);
  });
});

describe("correctDay (ADR 0142)", () => {
  it("writes the corrected day onto the stored work, its Shelf and Acquisition kept", async () => {
    const id = await addWork({ medium: "game", title: "Tetris", acquisition: "OWNED", reason: "" });
    await patchDocument(id, { engagement: "IN_PROGRESS", startedOn: "2026-01-02" });
    await correctDay(await work(id), "acquiredOn", "2026-01-01");
    await correctDay(await work(id), "startedOn", "");
    const now = await work(id);
    expect([now.engagement, now.acquisition, now.acquiredOn, now.startedOn]).toEqual(["IN_PROGRESS", "OWNED", "2026-01-01", ""]);
  });

  it("judges against the stored days, not a copy read earlier", async () => {
    const id = await addWork({ medium: "game", title: "Tetris", acquisition: "OWNED", reason: "" });
    await patchDocument(id, { engagement: "DONE", startedOn: "2026-01-02", finishedOn: "2026-01-09" });
    const stale = await work(id);
    await patchDocument(id, { startedOn: "2026-01-08" });
    await expect(correctDay(stale, "finishedOn", "2026-01-05")).rejects.toThrow("Finished can't be before Started");
    expect((await work(id)).finishedOn).toBe("2026-01-09");
  });
});
