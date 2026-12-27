// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { addDays, putDocument, todayStr } from "@lifeline/core";
import { anotherDay, click, control, fill, has, offersAnotherDay, peekTests, show, showWithToasts, stored, until } from "@lifeline/parts/testing";
import { arcadeApp } from "../index";
import { ArcadeScreen } from "../screens/ArcadeScreen";

/** The Arcade opens with what is in progress (#814): a row above the Gallery, each game's main button the stage's own act. */
peekTests([arcadeApp]);

const game = (title: string, fields: Record<string, unknown> = {}) =>
  putDocument({ type: "game", title, body: "", creator: "", engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: "2026-11-01", addedOn: "2026-01-01", coverUrl: "", ...fields } as never);

const row = () => document.querySelector<HTMLElement>('section[aria-label="In progress"]');
const inRow = () => [...(row()?.querySelectorAll<HTMLElement>("[data-in-progress]") ?? [])].map((li) => li.dataset.inProgress);
/** A Shelf segment ("In progress1"). */
const shelf = (label: string) => control(new RegExp(`^${label}`), "radio");

it("games in progress stand at the top, latest started first, each a case with its developer and progress", async () => {
  await game("Hades", { startedOn: "2026-10-01", creator: "Supergiant Games" });
  await game("Celeste", { startedOn: "2026-12-01" });
  await game("Outer Wilds", { engagement: "UNSTARTED", startedOn: "" });
  await show(<ArcadeScreen />);
  expect(await until(() => inRow().length === 2)).toBe(true);
  expect(inRow()).toEqual(["Celeste", "Hades"]);
  expect(row()!.textContent).toContain("Supergiant Games");
  expect(row()!.textContent).toContain("Playing, since");
  // Pressing the case opens the Work page, as in the Gallery.
  expect(row()!.querySelector('button[aria-label="Open Celeste"] [data-drawn-case]')).not.toBeNull();
  // Still in the Gallery below.
  expect(document.querySelectorAll('button[aria-label="Open Hades"]')).toHaveLength(2);
});

it("the main button finishes the game with no finish sheet, and its toast offers Another day, which corrects the Finished day", async () => {
  const { id } = await game("Celeste", { startedOn: addDays(todayStr(), -20) });
  await showWithToasts(<ArcadeScreen />);
  expect(await until(() => inRow().length === 1)).toBe(true);
  await click(control("Finish", "button"));
  expect(await until(async () => (await stored(id, "engagement")) === "DONE")).toBe(true);
  expect(await stored(id, "finishedOn")).toBe(todayStr());
  expect(await until(offersAnotherDay)).toBe(true);
  // Undo stays the stage's: the row's toast, as the ⋯ menu's, offers Another day.
  expect(has("Undo", "button")).toBe(false);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(await until(() => row() === null)).toBe(true);
  const earlier = addDays(todayStr(), -3);
  await anotherDay(earlier);
  expect(await until(async () => (await stored(id, "finishedOn")) === earlier)).toBe(true);
});

it("absent when nothing is in progress", async () => {
  await game("Outer Wilds", { engagement: "UNSTARTED", startedOn: "" });
  await show(<ArcadeScreen />);
  expect(await until(() => has("Open Outer Wilds", "button"))).toBe(true);
  expect(row()).toBeNull();
});

it("shows only while the page is unfiltered", async () => {
  await game("Celeste");
  await show(<ArcadeScreen />);
  expect(await until(() => inRow().length === 1)).toBe(true);

  await click(shelf("In progress"));
  expect(await until(() => row() === null)).toBe(true);
  await click(shelf("All"));
  expect(await until(() => inRow().length === 1)).toBe(true);

  await fill("Search games", "Celeste");
  expect(await until(() => row() === null)).toBe(true);
});
