// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { Route, Routes } from "react-router";
import { documentsWhere, patchDocument, putDocument } from "@lifeline/core";
import type { Part } from "@lifeline/parts";
import { click, control, has, peekTests, settle, show, until } from "@lifeline/parts/testing";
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
