// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { Route, Routes } from "react-router";
import { documentsWhere, getDocument, patchDocument, putDocument } from "@lifeline/core";
import type { Part } from "@lifeline/parts";
import type { Work } from "../domain/types";
import { click, control, has, offersAnotherDay, peekTests, pickDay, settle, show, showWithToasts, until } from "@lifeline/parts/testing";
import { cinemaApp } from "../index";
import { WorkScreen } from "./WorkScreen";

/** A Work page shows the work's Player in place of the cover while it is in progress, and the plain cover otherwise (ADR 0140). */
peekTests([cinemaApp]);

const work = (fields: Record<string, unknown> = {}) =>
  putDocument({ type: "movie", title: "A work", body: "", creator: "", engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: "2026-11-01", addedOn: "2026-01-01", ...fields });

const page = (id: string) => (
  <Routes location={`/work/${id}`}>
    <Route path="/work/:id" element={<WorkScreen />} />
  </Routes>
);

const player = () => document.querySelector('[data-work-player] [data-player="screen"]');

/** The Seasons section's button for Episode `name` ("S2E4"), pressed once watched. */
const sectionPart = (name: string) => [...document.querySelectorAll<HTMLElement>("button[aria-pressed]")].find((b) => b.title === name || b.title.startsWith(`${name} `));

it("a work in progress shows its player with the main button, until it is finished", async () => {
  const { id } = await work();
  await show(page(id));
  expect(await until(() => !!player())).toBe(true);
  expect(has("Finish", "button")).toBe(true);
  await patchDocument(id, { engagement: "DONE" });
  expect(await until(() => !player())).toBe(true);
  expect(document.querySelector("[data-work-player]")).toBeNull();
});

it("finishing a film from its page's player offers Another day in its toast", async () => {
  const { id } = await work();
  await showWithToasts(page(id));
  expect(await until(() => !!player())).toBe(true);
  await click(control("Finish", "button"));
  expect(await until(offersAnotherDay)).toBe(true);
});

it("a series in progress: the main button watches the next Episode, and the Seasons section and the player stay in step", async () => {
  const { id } = await work({ type: "series", title: "Severance", partsTracked: true, caughtUpGroup: 2, caughtUpPart: 2 });
  for (const number of [1, 2]) await putDocument({ type: "cinema_group", title: "", body: "", work: id, number, name: "", size: 9, firstPart: 0, liked: false, rating: 0 });
  await show(page(id));
  expect(await until(() => has("S2E4, not watched", "button"))).toBe(true);
  expect(has("Watch S2E3", "button")).toBe(true);

  // Marked in the player: the Seasons section follows.
  await click(control("S2E4, not watched", "button"));
  expect(await until(() => sectionPart("S2E4")?.getAttribute("aria-pressed") === "true")).toBe(true);

  // Marked in the Seasons section: the player follows.
  await click(sectionPart("S2E5")!);
  expect(await until(() => has("S2E5, watched", "button"))).toBe(true);
  const watched = async () => (await documentsWhere<Part>("cinema_part", "work", id)).filter((p) => p.readOn).map((p) => `${p.group}:${p.number}`).sort();
  expect(await watched()).toEqual(["2:4", "2:5"]);
});

it.each(["UNSTARTED", "DONE", "ABANDONED"])("a work %s shows its plain cover, no player", async (engagement) => {
  const { id } = await work({ engagement });
  await show(page(id));
  expect(await until(() => document.querySelector("h1") !== null)).toBe(true);
  await settle(50);
  expect(document.querySelector("[data-work-player]")).toBeNull();
});

describe("History: correcting Started and Finished (ADR 0142)", () => {
  const history = () => document.querySelector('section[aria-label="History"]');
  const shows = (label: string) => has(new RegExp(`^${label}, `), "button");

  it("a finished film's Finished day is corrected through the Cinema: only the day moves", async () => {
    const { id } = await work({ engagement: "DONE", startedOn: "2026-11-02", finishedOn: "2026-11-20", rating: 4 });
    await show(page(id));
    expect(await until(() => shows("Finished"))).toBe(true);
    expect(shows("Added")).toBe(false);
    await pickDay("Finished", "2026-11-12");
    expect(await until(async () => (await getDocument<Work>(id))?.finishedOn === "2026-11-12")).toBe(true);
    const row = (await getDocument<Work>(id))!;
    expect([row.engagement, row.startedOn, row.rating]).toEqual(["DONE", "2026-11-02", 4]);
  });

  it("a Finished day before Started is refused under the field, naming Started; the stored day stays", async () => {
    const { id } = await work({ engagement: "DONE", startedOn: "2026-11-15", finishedOn: "2026-11-20" });
    await show(page(id));
    expect(await until(() => shows("Finished"))).toBe(true);
    await pickDay("Finished", "2026-11-12");
    expect(await until(() => !!history()?.textContent?.includes("Finished can't be before Started"))).toBe(true);
    expect((await getDocument<Work>(id))?.finishedOn).toBe("2026-11-20");
  });

  it("a cleared Started day reads No date; the work keeps its Shelf", async () => {
    const { id } = await work({ engagement: "IN_PROGRESS", startedOn: "2026-11-15" });
    await show(page(id));
    expect(await until(() => shows("Started"))).toBe(true);
    await pickDay("Started", "");
    expect(await until(() => has("Started, No date", "button"))).toBe(true);
    expect((await getDocument<Work>(id))).toMatchObject({ engagement: "IN_PROGRESS", startedOn: "" });
  });

  it.each([
    ["UNSTARTED", {}, []],
    ["IN_PROGRESS", {}, ["Started"]],
    ["ABANDONED", { startedOn: "" }, ["Started"]],
    ["DONE", { startedOn: "", finishedOn: "" }, ["Started", "Finished"]],
    ["UNSTARTED", { startedOn: "2026-10-01", finishedOn: "2026-10-02" }, ["Started", "Finished"]],
  ] as const)("a work %s %o shows %o", async (engagement, days, expected) => {
    const { id } = await work({ engagement, startedOn: "", ...days });
    await show(page(id));
    expect(await until(() => document.querySelector("h1") !== null)).toBe(true);
    await settle(50);
    expect(["Started", "Finished"].filter(shows)).toEqual(expected);
  });
});
