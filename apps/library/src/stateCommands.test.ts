// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { documentsTable, formatHuman, initApps, invokeCommand, todayStr } from "@lifeline/core";
import { workTypeDefs, authorRole, authorTypeDef } from "./types";
import { libraryParts } from "./parts";
import { libraryStateCommands } from "./stateCommands";
import { addWork, allWorks, ensureAuthor, patchWork } from "./data/repo";

initApps([{ id: "library", title: "Library", types: [...workTypeDefs, authorTypeDef, ...libraryParts.typeDefs], roles: [authorRole], screens: [], cards: [], commands: [] }]);

const cmd = (id: string) => libraryStateCommands.find((c) => c.id === id)!;
const run = (id: string, args: Record<string, unknown>) => invokeCommand(cmd(id), args);
const get = async (id: string) => (await allWorks()).find((w) => w.id === id)!;
const add = (title: string, medium: "book" | "comic" = "book") => addWork({ medium, title, acquisition: "WANTED", reason: "" });

beforeEach(async () => {
  await documentsTable().clear();
});

describe("library.shelf", () => {
  it("starts, finishes (freeing the slot) and drops, as the buttons do", async () => {
    const id = await add("Dune");
    await run("library.nightstand", { work: "Dune", on: true });
    await run("library.shelf", { work: "Dune", shelf: "IN_PROGRESS" });
    let w = await get(id);
    expect([w.engagement, w.startedOn !== "", w.slot]).toEqual(["IN_PROGRESS", true, 1]);
    await run("library.shelf", { work: id, shelf: "DONE", finishedOn: todayStr() });
    w = await get(id);
    expect([w.engagement, w.finishedOn, w.slot, w.slottedOn]).toEqual(["DONE", todayStr(), 0, ""]);
    await run("library.shelf", { work: id, shelf: "ABANDONED" });
    expect((await get(id)).engagement).toBe("ABANDONED");
  });
  it("To read is the buttons' “Mark … again”: the started and finished days are cleared", async () => {
    const id = await add("Dune");
    await run("library.shelf", { work: id, shelf: "IN_PROGRESS" });
    await run("library.shelf", { work: id, shelf: "DONE", finishedOn: todayStr() });
    await run("library.shelf", { work: id, shelf: "UNSTARTED" });
    const w = await get(id);
    expect([w.engagement, w.startedOn, w.finishedOn]).toEqual(["UNSTARTED", "", ""]);
  });
  it("Done back to In progress keeps the started day", async () => {
    const id = await add("Dune");
    await run("library.shelf", { work: id, shelf: "IN_PROGRESS" });
    const started = (await get(id)).startedOn;
    await run("library.shelf", { work: id, shelf: "DONE" });
    await run("library.shelf", { work: id, shelf: "IN_PROGRESS" });
    const w = await get(id);
    expect([w.engagement, w.startedOn, w.finishedOn]).toEqual(["IN_PROGRESS", started, ""]);
  });
  it("refuses a finished date still to come, changing nothing", async () => {
    const id = await add("Dune");
    await expect(run("library.shelf", { work: id, shelf: "DONE", finishedOn: "2999-01-01" })).rejects.toThrow("A day still to come can't be picked.");
    expect((await get(id)).engagement).toBe("UNSTARTED");
  });
  it("refuses a finished date before the started day, naming it, changing nothing", async () => {
    const id = await add("Dune");
    await patchWork(await get(id), { engagement: "IN_PROGRESS", startedOn: "2026-03-10" });
    await expect(run("library.shelf", { work: id, shelf: "DONE", finishedOn: "2026-03-09" })).rejects.toThrow(`Finished can't be before Started (${formatHuman("2026-03-10")}).`);
    expect((await get(id)).engagement).toBe("IN_PROGRESS");
    await run("library.shelf", { work: id, shelf: "DONE", finishedOn: "2026-03-10" });
    expect((await get(id)).finishedOn).toBe("2026-03-10");
  });
  it("refuses a finished date off the Done shelf", async () => {
    await add("Dune");
    await expect(run("library.shelf", { work: "Dune", shelf: "ABANDONED", finishedOn: "2026-01-02" })).rejects.toThrow(/Done/);
  });
});

describe("library.acquisition", () => {
  it("moves Wanted, Owned, Borrowed and Gone", async () => {
    const id = await add("Dune");
    await run("library.acquisition", { work: "Dune", acquisition: "OWNED" });
    expect([(await get(id)).acquisition, (await get(id)).acquiredOn !== ""]).toEqual(["OWNED", true]);
    await run("library.acquisition", { work: "Dune", acquisition: "GONE" });
    expect((await get(id)).acquisition).toBe("GONE");
    await run("library.acquisition", { work: "Dune", acquisition: "WANTED" });
    expect([(await get(id)).acquisition, (await get(id)).acquiredOn]).toEqual(["WANTED", ""]);
  });
});

describe("library.nightstand", () => {
  it("refuses when the medium's slots are full, naming the holders", async () => {
    for (const t of ["A", "B", "C"]) {
      await add(t, "comic");
      await run("library.nightstand", { work: t, on: true });
    }
    await add("D", "comic");
    await expect(run("library.nightstand", { work: "D", on: true })).rejects.toThrow(/“A”, “B”, “C”/);
    await run("library.nightstand", { work: "A", on: false });
    await run("library.nightstand", { work: "D", on: true });
    expect((await allWorks()).find((w) => w.title === "D")!.slot).toBe(1);
  });
});

describe("library.catch-up and library.get", () => {
  it("moves the position, and get reports it", async () => {
    const id = await add("Dune");
    await patchWork(await get(id), { partCount: 10 });
    await patchWork(await get(id), { authors: [await ensureAuthor({ name: "Frank Herbert" })] });
    await run("library.catch-up", { work: "Dune", part: 4 });
    const w = await get(id);
    expect([w.caughtUpPart, w.engagement]).toEqual([4, "IN_PROGRESS"]);
    const { message } = await run("library.get", { work: "Dune" });
    expect(message).toContain("Frank Herbert");
    expect(message).toContain("Progress: 4 of 10 chapters read");
    expect(message).toContain("Shelf: In progress");
    await run("library.catch-up", { work: "Dune", part: 0 });
    expect((await get(id)).caughtUpPart).toBe(0);
  });
});

describe("library.get", () => {
  it("shows the synopsis, the series and its number, the original title and language, the cover and the external key", async () => {
    const id = await addWork({ medium: "manga", title: "Akira", acquisition: "WANTED", reason: "", externalKey: "openlibrary:/works/OL9W", coverUrl: "https://c/akira.jpg", synopsis: "Neo-Tokyo burns.", series: "Akira", seriesNumber: 2, originalTitle: "アキラ", originalLanguage: "Japanese" });
    const { message } = await run("library.get", { work: id });
    for (const line of ["Synopsis: Neo-Tokyo burns.", "Series: Akira #2", "Original title: アキラ", "Original language: Japanese", "Cover: https://c/akira.jpg", "External key: openlibrary:/works/OL9W"]) expect(message).toContain(line);
  });
});


describe("library.set-days", () => {
  /** A book read from 1 to 10 March 2026, owned since February. */
  const readBook = async () => {
    const id = await add("Dune");
    await patchWork(await get(id), { engagement: "DONE", startedOn: "2026-03-01", finishedOn: "2026-03-10", acquisition: "OWNED", acquiredOn: "2026-02-01", slot: 0 });
    return id;
  };
  const days = async (id: string) => {
    const w = await get(id);
    return [w.acquiredOn, w.startedOn, w.finishedOn];
  };

  it("sets the days given and keeps the ones left out, never moving the Shelf", async () => {
    const id = await readBook();
    const { message } = await run("library.set-days", { work: "Dune", startedOn: "2026-02-20", finishedOn: "2026-02-28" });
    expect(await days(id)).toEqual(["2026-02-01", "2026-02-20", "2026-02-28"]);
    expect([(await get(id)).engagement, (await get(id)).acquisition]).toEqual(["DONE", "OWNED"]);
    expect(message).toBe("Dune: Started 2026-02-20 · Finished 2026-02-28");
    await run("library.set-days", { work: id, acquiredOn: "2026-01-15" });
    expect(await days(id)).toEqual(["2026-01-15", "2026-02-20", "2026-02-28"]);
  });

  it("clears only the days named in clear", async () => {
    const id = await readBook();
    const { message } = await run("library.set-days", { work: id, clear: ["startedOn", "acquiredOn"] });
    expect(await days(id)).toEqual(["", "", "2026-03-10"]);
    expect([(await get(id)).engagement, (await get(id)).acquisition]).toEqual(["DONE", "OWNED"]);
    expect(message).toBe("Dune: Acquired cleared · Started cleared");
  });

  it("refuses a day still to come, changing nothing", async () => {
    const id = await readBook();
    await expect(run("library.set-days", { work: id, acquiredOn: "2026-01-01", finishedOn: "2999-01-01" })).rejects.toThrow("A day still to come can't be picked. Nothing was changed.");
    expect(await days(id)).toEqual(["2026-02-01", "2026-03-01", "2026-03-10"]);
  });

  it("refuses Finished before Started and Started after Finished, naming the other day; the same day is fine", async () => {
    const id = await readBook();
    await expect(run("library.set-days", { work: id, finishedOn: "2026-02-28" })).rejects.toThrow(`Finished can't be before Started (${formatHuman("2026-03-01")}). Nothing was changed.`);
    await expect(run("library.set-days", { work: id, startedOn: "2026-03-11", acquiredOn: "2026-01-01" })).rejects.toThrow(`Started can't be after Finished (${formatHuman("2026-03-10")}).`);
    expect(await days(id)).toEqual(["2026-02-01", "2026-03-01", "2026-03-10"]);
    await run("library.set-days", { work: id, startedOn: "2026-03-10" });
    expect(await days(id)).toEqual(["2026-02-01", "2026-03-10", "2026-03-10"]);
  });

  it("never compares with a day being cleared", async () => {
    const id = await readBook();
    await run("library.set-days", { work: id, startedOn: "2026-03-20", clear: ["finishedOn"] });
    expect(await days(id)).toEqual(["2026-02-01", "2026-03-20", ""]);
  });

  it("refuses a day that doesn't apply to the work, saying which Shelf or Acquisition it needs", async () => {
    const id = await add("Dune");
    await expect(run("library.set-days", { work: id, startedOn: "2026-03-01" })).rejects.toThrow("“Dune” is To read: a Started day needs In progress, Done or Dropped. Nothing was changed.");
    await expect(run("library.set-days", { work: id, acquiredOn: "2026-03-01" })).rejects.toThrow("“Dune” is Wanted: an Acquired day needs Owned, Borrowed or Gone. Nothing was changed.");
    await run("library.shelf", { work: id, shelf: "IN_PROGRESS" });
    const started = (await get(id)).startedOn;
    await expect(run("library.set-days", { work: id, startedOn: "2026-01-01", finishedOn: "2026-03-01" })).rejects.toThrow("“Dune” is In progress: a Finished day needs Done. Nothing was changed.");
    expect([(await get(id)).startedOn, (await get(id)).finishedOn]).toEqual([started, ""]);
  });

  it("refuses a call that sets and clears nothing, and a day both given and cleared", async () => {
    const id = await readBook();
    await expect(run("library.set-days", { work: id })).rejects.toThrow("Give a day to set or name one in clear; nothing was changed");
    await expect(run("library.set-days", { work: id, startedOn: "2026-02-01", clear: ["startedOn"] })).rejects.toThrow("Clear: Started is both given and cleared; nothing was changed");
    expect(await days(id)).toEqual(["2026-02-01", "2026-03-01", "2026-03-10"]);
  });
});
