// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { Route, Routes } from "react-router";
import { documentsWhere, patchDocument, putDocument } from "@lifeline/core";
import type { Part } from "@lifeline/parts";
import { click, control, has, peekTests, settle, show, until } from "@lifeline/parts/testing";
import { discothequeApp } from "../index";
import { WorkScreen } from "./WorkScreen";

/** A Work page shows the work's Player in place of the cover while it is in progress, and the plain cover otherwise (ADR 0140). */
peekTests([discothequeApp]);

const work = (fields: Record<string, unknown> = {}) =>
  putDocument({ type: "music", title: "A work", body: "", creator: "", engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: "2026-11-01", addedOn: "2026-01-01", ...fields });

const page = (id: string) => (
  <Routes location={`/work/${id}`}>
    <Route path="/work/:id" element={<WorkScreen />} />
  </Routes>
);

const player = () => document.querySelector('[data-work-player] [data-player="deck"]');

/** The Tracks section's button for Track `n` (named by its number, pressed once heard). */
const sectionPart = (n: number) => [...document.querySelectorAll<HTMLElement>("button[aria-pressed]")].find((b) => b.textContent === String(n));

it("a work in progress shows its player with the main button, until it is finished", async () => {
  const { id } = await work();
  await show(page(id));
  expect(await until(() => !!player())).toBe(true);
  expect(has("Finish", "button")).toBe(true);
  await patchDocument(id, { engagement: "DONE" });
  expect(await until(() => !player())).toBe(true);
  expect(document.querySelector("[data-work-player]")).toBeNull();
});

it("an album in progress: the main button hears the next Track, and the Tracks section and the player stay in step", async () => {
  const { id } = await work({ title: "Blue", partsTracked: true, size: 10, caughtUpPart: 3 });
  await show(page(id));
  expect(await until(() => has("Track 5, not heard", "button"))).toBe(true);
  expect(has("Hear Track 4", "button")).toBe(true);

  // Marked in the player: the Tracks section follows.
  await click(control("Track 5, not heard", "button"));
  expect(await until(() => sectionPart(5)?.getAttribute("aria-pressed") === "true")).toBe(true);

  // Marked in the Tracks section: the player follows.
  await click(sectionPart(6)!);
  expect(await until(() => has("Track 6, heard", "button"))).toBe(true);
  const heard = async () => (await documentsWhere<Part>("discotheque_part", "work", id)).filter((p) => p.readOn).map((p) => p.number).sort();
  expect(await heard()).toEqual([5, 6]);
});

it.each(["UNSTARTED", "DONE", "ABANDONED"])("a work %s shows its plain cover, no player", async (engagement) => {
  const { id } = await work({ engagement });
  await show(page(id));
  expect(await until(() => document.querySelector("h1") !== null)).toBe(true);
  await settle(50);
  expect(document.querySelector("[data-work-player]")).toBeNull();
});
