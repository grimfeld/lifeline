// @vitest-environment jsdom
// The Work types carry the Parts kit (ADR 0074), whose UI imports need a DOM.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { documentsTable, getDocument, initApps, patchDocument } from "@lifeline/core";
import { workTypeDefs, playlistTypeDef } from "../types";
import type { Work } from "../domain/types";
import { addWork, correctDay, normalize, patchWork } from "./repo";

initApps([{ id: "discotheque", title: "Discotheque", types: [...workTypeDefs, playlistTypeDef], screens: [], cards: [], commands: [] }]);

const work = async (id: string) => normalize((await getDocument<Work>(id))!);

beforeEach(async () => {
  await documentsTable().clear();
});

describe("patchWork", () => {
  it("writes only the patched fields, never reverting what changed since the copy was read (CR-51)", async () => {
    const id = await addWork({ medium: "music", title: "Blue", reason: "" });
    const stale = await work(id);
    await patchDocument(id, { rating: 4, liked: true });
    await patchWork(stale, { year: 1984, coverUrl: "https://covers/x.jpg" });
    const now = await work(id);
    expect([now.year, now.coverUrl, now.rating, now.liked]).toEqual([1984, "https://covers/x.jpg", 4, true]);
  });
});

describe("correctDay (ADR 0142)", () => {
  it("writes the corrected day onto the stored work, its Shelf and Marks kept", async () => {
    const id = await addWork({ medium: "music", title: "Blue", reason: "" });
    await patchDocument(id, { engagement: "DONE", startedOn: "2026-01-02", finishedOn: "2026-01-09", rating: 4 });
    await correctDay(await work(id), "finishedOn", "2026-01-05");
    const now = await work(id);
    expect([now.engagement, now.startedOn, now.finishedOn, now.rating]).toEqual(["DONE", "2026-01-02", "2026-01-05", 4]);
  });

  it("judges against the stored days, not a copy read earlier", async () => {
    const id = await addWork({ medium: "music", title: "Blue", reason: "" });
    await patchDocument(id, { engagement: "DONE", startedOn: "2026-01-02", finishedOn: "2026-01-09" });
    const stale = await work(id);
    await patchDocument(id, { startedOn: "2026-01-08" });
    await expect(correctDay(stale, "finishedOn", "2026-01-05")).rejects.toThrow("Finished can't be before Started");
    expect((await work(id)).finishedOn).toBe("2026-01-09");
  });
});
