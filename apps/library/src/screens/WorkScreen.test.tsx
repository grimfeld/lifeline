// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { Route, Routes } from "react-router";
import { documentsWhere, getDocument, patchDocument, putDocument } from "@lifeline/core";
import type { Part } from "@lifeline/parts";
import { click, control, has, offersAnotherDay, peekTests, pickDay, settle, show, showWithToasts, until } from "@lifeline/parts/testing";
import type { Work } from "../domain/types";
import { libraryApp } from "../index";
import { WorkScreen } from "./WorkScreen";

/** A Library Work page shows the open book in place of the cover while the work is in progress (ADR 0140). */
peekTests([libraryApp]);

const work = (fields: Record<string, unknown>) =>
  putDocument({ type: "manga", title: "Vinland Saga", body: "", authors: [], engagement: "IN_PROGRESS", acquisition: "OWNED", slot: 0, addedOn: "2026-01-01", startedOn: "2026-11-01", partsTracked: true, size: 18, caughtUpPart: 3, ...fields });

const page = (id: string) => (
  <Routes location={`/work/${id}`}>
    <Route path="/work/:id" element={<WorkScreen />} />
  </Routes>
);

/** The Parts section's button for Part `n` (named by its number, pressed once read). */
const sectionPart = (n: number) => [...document.querySelectorAll<HTMLElement>("button[aria-pressed]")].find((b) => b.textContent === String(n));

it("a work in progress shows its player and the main button; the Parts section and the player stay in step", async () => {
  const { id } = await work({});
  await show(page(id));
  expect(await until(() => has("Chapter 6, not read", "button"))).toBe(true);
  expect(document.querySelector("[data-work-player]")).not.toBeNull();
  expect(has("Read Chapter 4", "button")).toBe(true);

  // Marked in the player: the Parts section follows.
  await click(control("Chapter 6, not read", "button"));
  expect(await until(() => sectionPart(6)?.getAttribute("aria-pressed") === "true")).toBe(true);

  // Marked in the Parts section: the player follows.
  await click(sectionPart(5)!);
  expect(await until(() => has("Chapter 5, read", "button"))).toBe(true);
  expect((await documentsWhere<Part>("library_part", "work", id)).filter((p) => p.readOn).map((p) => p.number).sort()).toEqual([5, 6]);
});

it("finishing a work from its page's player offers Another day in its toast", async () => {
  const { id } = await work({ type: "book", title: "Dune", partsTracked: false });
  await showWithToasts(page(id));
  expect(await until(() => has("Finish", "button"))).toBe(true);
  await click(control("Finish", "button"));
  expect(await until(offersAnotherDay)).toBe(true);
});

it("finishing the work brings the plain cover back", async () => {
  const { id } = await work({});
  await show(page(id));
  expect(await until(() => !!document.querySelector("[data-work-player]"))).toBe(true);
  await patchDocument(id, { engagement: "DONE" });
  expect(await until(() => !document.querySelector("[data-work-player]"))).toBe(true);
  expect(has("Read Chapter 4", "button")).toBe(false);
});

it.each(["UNSTARTED", "DONE", "ABANDONED"])("a work %s shows its plain cover, no player", async (engagement) => {
  const { id } = await work({ engagement });
  await show(page(id));
  expect(await until(() => has("Title", "textbox") || document.querySelector("h1") !== null)).toBe(true);
  await settle(50);
  expect(document.querySelector("[data-work-player]")).toBeNull();
  expect(has(/^Chapter \d+, /)).toBe(false);
});

describe("History: correcting Acquired, Started and Finished (ADR 0142)", () => {
  const shows = (label: string) => has(new RegExp(`^${label}, `), "button");

  it("Acquired is corrected through the Library: only the day moves; Added and Slotted stay read-only", async () => {
    const { id } = await work({ acquisition: "OWNED", acquiredOn: "2026-11-20", slot: 1, slottedOn: "2026-11-21" });
    await show(page(id));
    expect(await until(() => shows("Acquired"))).toBe(true);
    expect(["Added", "Slotted"].filter(shows)).toEqual([]);
    await pickDay("Acquired", "2026-11-12");
    expect(await until(async () => (await getDocument<Work>(id))?.acquiredOn === "2026-11-12")).toBe(true);
    expect(await getDocument<Work>(id)).toMatchObject({ engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: "2026-11-01", slot: 1, slottedOn: "2026-11-21" });
  });

  it.each([
    ["UNSTARTED", "WANTED", {}, []],
    ["UNSTARTED", "OWNED", {}, ["Acquired"]],
    ["UNSTARTED", "BORROWED", {}, ["Acquired"]],
    ["UNSTARTED", "GONE", {}, ["Acquired"]],
    ["UNSTARTED", "WANTED", { acquiredOn: "2026-10-01" }, ["Acquired"]],
    ["IN_PROGRESS", "WANTED", {}, ["Started"]],
    ["DONE", "OWNED", {}, ["Acquired", "Started", "Finished"]],
  ] as const)("a work %s, %s %o shows %o", async (engagement, acquisition, days, expected) => {
    const { id } = await work({ engagement, acquisition, startedOn: "", ...days });
    await show(page(id));
    expect(await until(() => document.querySelector("h1") !== null)).toBe(true);
    await settle(50);
    expect(["Acquired", "Started", "Finished"].filter(shows)).toEqual(expected);
  });
});
