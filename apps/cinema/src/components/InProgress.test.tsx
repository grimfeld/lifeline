// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { documentsWhere, putDocument, todayStr } from "@lifeline/core";
import type { Part } from "@lifeline/parts";
import { click, control, fill, has, offersAnotherDay, peekTests, settle, show, showWithToasts, stored, until } from "@lifeline/parts/testing";
import { cinemaApp } from "../index";
import { CinemaScreen } from "../screens/CinemaScreen";

/** The Cinema opens with what is in progress (#810): a row above the Gallery, each work's main button the stage's own act. */
peekTests([cinemaApp]);

const work = (type: string, title: string, fields: Record<string, unknown> = {}) =>
  putDocument({ type, title, body: "", creator: "", engagement: "IN_PROGRESS", startedOn: "2026-11-01", addedOn: "2026-01-01", coverUrl: "", liked: false, rating: 0, ...fields } as never);

const row = () => document.querySelector<HTMLElement>('section[aria-label="In progress"]');
/** A medium filter chip ("Series 1"): the Quick add has type buttons of the same names. */
const chip = (label: string) => [...document.querySelectorAll<HTMLElement>("button[aria-pressed]")].find((b) => b.textContent!.startsWith(label))!;
const inRow = () => [...(row()?.querySelectorAll<HTMLElement>("[data-in-progress]") ?? [])].map((li) => li.dataset.inProgress);

it("works in progress stand at the top, latest started first, with their creator and progress", async () => {
  await work("movie", "Heat", { startedOn: "2026-10-01", creator: "Michael Mann" });
  await work("series", "Severance", { startedOn: "2026-12-01", partsTracked: true, caughtUpGroup: 0, caughtUpPart: 7 });
  await work("movie", "Stalker", { engagement: "UNSTARTED", startedOn: "" });
  await show(<CinemaScreen />);
  expect(await until(() => inRow().length === 2)).toBe(true);
  expect(inRow()).toEqual(["Severance", "Heat"]);
  expect(row()!.textContent).toContain("Michael Mann");
  expect(row()!.textContent).toContain("7 episodes");
  // Pressing the work opens its Work page, as in the Gallery: the first "Open <title>" on the page is the row's.
  expect(row()!.querySelector('button[aria-label="Open Severance"]')).not.toBeNull();
  // Still in the Gallery below.
  expect(document.querySelectorAll('button[aria-label="Open Heat"]')).toHaveLength(2);
});

it("a series' main button watches its next Episode, as on its Work page", async () => {
  const { id } = await work("series", "Severance", { partsTracked: true, caughtUpGroup: 2, caughtUpPart: 2 });
  await show(<CinemaScreen />);
  expect(await until(() => inRow().length === 1)).toBe(true);
  await click(control("S2E3", "button"));
  const read = async () => (await documentsWhere<Part>("cinema_part", "work", id)).map((p) => [p.group, p.number, p.readOn]);
  await until(async () => (await read()).length > 0);
  expect(await read()).toEqual([[2, 3, todayStr()]]);
});

it("a film's main button finishes it, and no finish sheet opens", async () => {
  const { id } = await work("movie", "Heat");
  await show(<CinemaScreen />);
  expect(await until(() => inRow().length === 1)).toBe(true);
  await click(control("Finish", "button"));
  expect(await until(async () => (await stored(id, "engagement")) === "DONE")).toBe(true);
  await settle(50);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(await until(() => row() === null)).toBe(true);
});

it("a film finished from the row offers Another day in its toast", async () => {
  await work("movie", "Heat");
  await showWithToasts(<CinemaScreen />);
  expect(await until(() => inRow().length === 1)).toBe(true);
  await click(control("Finish", "button"));
  expect(await until(offersAnotherDay)).toBe(true);
});

it("absent when nothing is in progress", async () => {
  await work("movie", "Stalker", { engagement: "UNSTARTED", startedOn: "" });
  await show(<CinemaScreen />);
  expect(await until(() => has("Open Stalker", "button"))).toBe(true);
  expect(row()).toBeNull();
});

it("shows only while unfiltered, and follows the medium filter", async () => {
  await work("movie", "Heat");
  await work("series", "Severance");
  await show(<CinemaScreen />);
  expect(await until(() => inRow().length === 2)).toBe(true);

  await click(chip("Series"));
  expect(await until(() => inRow().length === 1)).toBe(true);
  expect(inRow()).toEqual(["Severance"]);
  await click(chip("All"));
  expect(await until(() => inRow().length === 2)).toBe(true);

  await fill("Search films", "Heat");
  expect(await until(() => row() === null)).toBe(true);
});
