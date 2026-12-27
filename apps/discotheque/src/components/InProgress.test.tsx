// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { documentsWhere, putDocument, todayStr } from "@lifeline/core";
import type { Part } from "@lifeline/parts";
import { click, control, offersAnotherDay, peekTests, settle, show, showWithToasts, stored, until } from "@lifeline/parts/testing";
import { discothequeApp } from "../index";
import { DiscothequeScreen } from "../screens/DiscothequeScreen";

/** The Discotheque opens with what is in progress (#810): a row above the Gallery, each album's main button the stage's own act. */
peekTests([discothequeApp]);

const album = (title: string, fields: Record<string, unknown> = {}) =>
  putDocument({ type: "music", title, body: "", creator: "", engagement: "IN_PROGRESS", startedOn: "2026-11-01", addedOn: "2026-01-01", coverUrl: "", liked: false, rating: 0, ...fields } as never);

const row = () => document.querySelector<HTMLElement>('section[aria-label="In progress"]');
const inRow = () => [...(row()?.querySelectorAll<HTMLElement>("[data-in-progress]") ?? [])].map((li) => li.dataset.inProgress);

it("albums in progress stand at the top, latest started first, each a sleeve with its record out", async () => {
  await album("Hejira", { startedOn: "2026-10-01", creator: "Joni Mitchell" });
  await album("Blue", { startedOn: "2026-12-01", partsTracked: true, size: 10, caughtUpPart: 3 });
  await album("Court and Spark", { engagement: "DONE" });
  await show(<DiscothequeScreen />);
  expect(await until(() => inRow().length === 2)).toBe(true);
  expect(inRow()).toEqual(["Blue", "Hejira"]);
  expect(row()!.textContent).toContain("Joni Mitchell");
  expect(row()!.textContent).toContain("3 of 10 tracks");
  expect(row()!.querySelector('button[aria-label="Open Blue"] [data-drawn-sleeve]')?.getAttribute("data-record")).toBe("out");
});

it("an album's main button hears its next track, as on its Work page", async () => {
  const { id } = await album("Blue", { partsTracked: true, size: 10, caughtUpPart: 3 });
  await show(<DiscothequeScreen />);
  expect(await until(() => inRow().length === 1)).toBe(true);
  await click(control("Track 4", "button"));
  const read = async () => (await documentsWhere<Part>("discotheque_part", "work", id)).map((p) => [p.number, p.readOn]);
  await until(async () => (await read()).length > 0);
  expect(await read()).toEqual([[4, todayStr()]]);
});

it("finishing an untracked album from the row opens no finish sheet", async () => {
  const { id } = await album("Hejira");
  await show(<DiscothequeScreen />);
  expect(await until(() => inRow().length === 1)).toBe(true);
  await click(control("Finish", "button"));
  expect(await until(async () => (await stored(id, "engagement")) === "DONE")).toBe(true);
  await settle(50);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(await until(() => row() === null)).toBe(true);
});

it("absent under the Liked filter", async () => {
  await album("Blue");
  await show(<DiscothequeScreen />);
  expect(await until(() => inRow().length === 1)).toBe(true);
  await click(document.querySelector<HTMLElement>('button[title="Only what I liked"]')!);
  expect(await until(() => row() === null)).toBe(true);
});

it("an album finished from the row offers Another day in its toast", async () => {
  await album("Hejira");
  await showWithToasts(<DiscothequeScreen />);
  expect(await until(() => inRow().length === 1)).toBe(true);
  await click(control("Finish", "button"));
  expect(await until(offersAnotherDay)).toBe(true);
});
