// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { putDocument, todayStr } from "@lifeline/core";
import { toast, Toaster } from "@lifeline/ui";
import { click, control, fill, has, peekTests, settle, show, stored, until } from "@lifeline/parts/testing";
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

it("the main button finishes the game as the stage does: no finish sheet, and Undo brings it back to Playing", async () => {
  const { id } = await game("Celeste");
  toast.dismiss();
  await show(
    <>
      <ArcadeScreen />
      <Toaster />
    </>,
  );
  expect(await until(() => inRow().length === 1)).toBe(true);
  await click(control("Finish", "button"));
  expect(await until(async () => (await stored(id, "engagement")) === "DONE")).toBe(true);
  expect(await stored(id, "finishedOn")).toBe(todayStr());
  expect(await until(() => has("Undo", "button"))).toBe(true);
  await settle(50);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(await until(() => row() === null)).toBe(true);
  await click(control("Undo", "button"));
  expect(await until(async () => (await stored(id, "engagement")) === "IN_PROGRESS")).toBe(true);
  expect([await stored(id, "startedOn"), await stored(id, "finishedOn")]).toEqual(["2026-11-01", ""]);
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
