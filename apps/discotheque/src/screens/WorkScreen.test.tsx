// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { Route, Routes } from "react-router";
import { documentsWhere, getDocument, patchDocument, putDocument } from "@lifeline/core";
import type { Part } from "@lifeline/parts";
import { click, control, has, offersAnotherDay, peekTests, pickDay, settle, show, showWithToasts, until } from "@lifeline/parts/testing";
import type { Work } from "../domain/types";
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

it("finishing an album from its page's player offers Another day in its toast", async () => {
  const { id } = await work();
  await showWithToasts(page(id));
  expect(await until(() => !!player())).toBe(true);
  await click(control("Finish", "button"));
  expect(await until(offersAnotherDay)).toBe(true);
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

describe("History: correcting Started and Finished (ADR 0142)", () => {
  const shows = (label: string) => has(new RegExp(`^${label}, `), "button");

  it("a listened album's Finished day is corrected through the Discotheque: only the day moves; Added stays read-only", async () => {
    const { id } = await work({ engagement: "DONE", startedOn: "2026-11-02", finishedOn: "2026-11-20", rating: 4 });
    await show(page(id));
    expect(await until(() => shows("Finished"))).toBe(true);
    expect(shows("Added")).toBe(false);
    await pickDay("Finished", "2026-11-12");
    expect(await until(async () => (await getDocument<Work>(id))?.finishedOn === "2026-11-12")).toBe(true);
    expect(await getDocument<Work>(id)).toMatchObject({ engagement: "DONE", startedOn: "2026-11-02", rating: 4 });
  });

  it.each([
    ["UNSTARTED", []],
    ["IN_PROGRESS", ["Started"]],
    ["DONE", ["Started", "Finished"]],
  ] as const)("an album %s shows %o", async (engagement, expected) => {
    const { id } = await work({ engagement, startedOn: "" });
    await show(page(id));
    expect(await until(() => document.querySelector("h1") !== null)).toBe(true);
    await settle(50);
    expect(["Started", "Finished"].filter(shows)).toEqual(expected);
  });
});
