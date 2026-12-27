// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { addDays, documentsWhere, getDocument, putDocument, todayStr, type Document } from "@lifeline/core";
import { ScreenPlayer, Stage, type Part } from "@lifeline/parts";
import { click, control, datePicker, has, peekTests, pickDay, settle, show, until } from "@lifeline/parts/testing";
import { cinemaApp } from "./index";
import { useCinemaStage, useCinemaWaiting } from "./stage";

/** The Cinema hands its works in progress to Culture's stage (ADR 0140). */
peekTests([cinemaApp]);

function OnStage() {
  return <Stage works={useCinemaStage()} />;
}

const work = (type: string, title: string, fields: Record<string, unknown> = {}) =>
  putDocument({ type, title, body: "", creator: "", engagement: "IN_PROGRESS", startedOn: "2026-11-01", addedOn: "2026-01-01", ...fields });

async function drawn(name: string, role = "button") {
  for (let i = 0; i < 100 && !has(name, role); i++) await settle(10);
  return control(name, role);
}

it("a series' main button watches its next Episode", async () => {
  const { id } = await work("series", "Severance", { partsTracked: true, caughtUpGroup: 2, caughtUpPart: 2 });
  await show(<OnStage />);
  await click(await drawn("Watch S2E3"));
  const read = async () => (await documentsWhere<Part>("cinema_part", "work", id)).map((p) => [p.group, p.number, p.readOn]);
  // The click starts the write; the store answers it later.
  await until(async () => (await read()).length > 0);
  expect(await read()).toEqual([[2, 3, todayStr()]]);
});

it("a film's main button finishes it", async () => {
  const { id } = await work("movie", "Heat");
  await show(<OnStage />);
  await click(await drawn("Finish"));
  for (let i = 0; i < 50 && (await getDocument<{ engagement: string } & Document>(id))?.engagement !== "DONE"; i++) await settle(10);
  expect((await getDocument<{ engagement: string } & Document>(id))?.engagement).toBe("DONE");
});

function EmptyStage() {
  return <Stage works={[]} waiting={useCinemaWaiting()} />;
}

it("with nothing in progress, the empty stage offers what is waiting to watch, and starts it", async () => {
  const { id } = await work("movie", "Aftersun", { engagement: "UNSTARTED", startedOn: "" });
  await work("movie", "Seen", { engagement: "DONE" });
  await show(<EmptyStage />);
  await click(await drawn("Start Aftersun"));
  expect(has("Start Seen", "button")).toBe(false);
  for (let i = 0; i < 50 && (await getDocument<{ engagement: string } & Document>(id))?.engagement !== "IN_PROGRESS"; i++) await settle(10);
  expect((await getDocument<{ engagement: string } & Document>(id))?.engagement).toBe("IN_PROGRESS");
});

type Stored = { engagement: string; startedOn: string; finishedOn: string; rating: number } & Document;

/** Wait until the work `id` as stored passes `ok`. */
async function storedWhen(id: string, ok: (w: Stored) => boolean) {
  for (let i = 0; i < 50 && !ok((await getDocument<Stored>(id))!); i++) await settle(10);
  return (await getDocument<Stored>(id))!;
}

it("finishing from the stage opens the finish sheet; its stars are kept, and Not done yet puts it back in progress with its started day", async () => {
  const { id } = await work("movie", "Heat");
  await show(<OnStage />);
  await click(await drawn("Finish"));
  await storedWhen(id, (w) => w.engagement === "DONE");
  // Finished today, and moved to another day from the sheet through the App's operation.
  expect(datePicker("Watched").getAttribute("aria-label")).not.toContain("No date");
  await pickDay("Watched", addDays(todayStr(), -1));
  expect((await storedWhen(id, (w) => w.finishedOn !== todayStr())).finishedOn).toBe(addDays(todayStr(), -1));
  await click(control("3 stars", "radio"));
  expect((await storedWhen(id, (w) => w.rating === 3)).rating).toBe(3);
  await click(control("Not done yet", "button"));
  const back = await storedWhen(id, (w) => w.engagement === "IN_PROGRESS");
  expect([back.engagement, back.startedOn, back.finishedOn, back.rating]).toEqual(["IN_PROGRESS", "2026-11-01", "", 3]);
});

it("a day before the work's Started day is refused under the day in the finish sheet, and Finished stays", async () => {
  const { id } = await work("movie", "Heat", { startedOn: todayStr() });
  await show(<OnStage />);
  await click(await drawn("Finish"));
  await storedWhen(id, (w) => w.engagement === "DONE");
  await pickDay("Watched", addDays(todayStr(), -1));
  expect(document.querySelector('[role="alert"]')?.textContent).toMatch(/^Finished can't be before Started/);
  expect((await getDocument<Stored>(id))!.finishedOn).toBe(todayStr());
});

it("Not done yet keeps a work with no started day in progress", async () => {
  const { id } = await work("movie", "Heat", { startedOn: "" });
  await show(<OnStage />);
  await click(await drawn("Finish"));
  await storedWhen(id, (w) => w.engagement === "DONE");
  await click(control("Not done yet", "button"));
  const back = await storedWhen(id, (w) => w.engagement !== "DONE");
  expect([back.engagement, back.finishedOn]).toEqual(["IN_PROGRESS", ""]);
});

it("the ⋯ menu tracks an untracked series' Episodes", async () => {
  const { id } = await work("series", "Severance");
  await show(<OnStage />);
  await click(await drawn("More actions"));
  await click(await drawn("Track episodes", "menuitem"));
  await drawn("Watch Episode 1");
  expect((await getDocument<{ partsTracked: boolean } & Document>(id))?.partsTracked).toBe(true);
});

it("a film's ⋯ menu offers no Parts to track", async () => {
  await work("movie", "Heat");
  await show(<OnStage />);
  await click(await drawn("More actions"));
  await drawn("Delete", "menuitem");
  expect(has(/^Track /, "menuitem")).toBe(false);
});

/** The stage as Culture draws it, with the screen player for series and films. */
function ScreensOnStage() {
  return <Stage works={useCinemaStage()} players={{ series: ScreenPlayer, movie: ScreenPlayer }} />;
}

/** Wait until the Episodes of `id` watched on a day of their own are `keys` ("2:3"). */
async function watchedDays(id: string, keys: string[]) {
  const days = async () => (await documentsWhere<Part>("cinema_part", "work", id)).filter((p) => p.readOn).map((p) => `${p.group}:${p.number}`).sort();
  for (let i = 0; i < 50 && JSON.stringify(await days()) !== JSON.stringify(keys); i++) await settle(10);
  return days();
}

it("an Episode under the screen marks it, and unmarks it once marked on a day of its own", async () => {
  const { id } = await work("series", "Severance", { partsTracked: true, caughtUpGroup: 2, caughtUpPart: 2 });
  await show(<ScreensOnStage />);
  const three = await drawn("S2E3, not watched");
  expect(three.hasAttribute("aria-pressed")).toBe(false);
  expect(three.hasAttribute("aria-haspopup")).toBe(false);
  await click(three);
  expect(await watchedDays(id, ["2:3"])).toEqual(["2:3"]);
  await click(await drawn("S2E3, watched"));
  expect(await watchedDays(id, [])).toEqual([]);
  await drawn("S2E3, not watched");
});

it("the screen's strip holds the current Season only, named for it", async () => {
  await work("series", "Severance", { partsTracked: true, caughtUpGroup: 2, caughtUpPart: 2 });
  await show(<ScreensOnStage />);
  await drawn("S2E3, not watched");
  expect(document.querySelector('[role="group"][aria-label="Season 2"]')).not.toBeNull();
  expect(has(/^S1E\d+, /)).toBe(false);
});

it("an Episode covered by Caught up to opens its Part dialog from the screen", async () => {
  await work("series", "Severance", { partsTracked: true, caughtUpGroup: 2, caughtUpPart: 2 });
  await show(<ScreensOnStage />);
  const two = await drawn("S2E2, watched");
  expect(two.getAttribute("aria-haspopup")).toBe("dialog");
  await click(two);
  for (let i = 0; i < 50 && !document.querySelector('[role="dialog"]'); i++) await settle(10);
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("S2E2");
});

it("a film is a screen with no Episodes; a series whose Episodes aren't tracked too", async () => {
  await work("movie", "Heat", { startedOn: "2026-12-01" });
  await work("series", "Dark", { partsTracked: false });
  await show(<ScreensOnStage />);
  await drawn("Finish");
  expect(document.querySelector('[data-player="screen"]')).not.toBeNull();
  expect(document.querySelector('[data-player="screen"] [role="group"]')).toBeNull();
  await click(control("Dark, watching", "button"));
  await drawn("Finish");
  expect(document.querySelector('[data-player="screen"] [role="group"]')).toBeNull();
});

it("watching a Season's last Episode keeps keyboard focus in the player, on the next Season's first", async () => {
  const { id } = await work("series", "Severance", { partsTracked: true, caughtUpGroup: 1, caughtUpPart: 2 });
  for (const number of [1, 2]) await putDocument({ type: "cinema_group", title: "", body: "", work: id, number, name: "", size: 3, firstPart: 0, liked: false, rating: 0 });
  await show(<ScreensOnStage />);
  const last = await drawn("S1E3, not watched");
  last.focus();
  await click(last);
  const next = await drawn("S2E1, not watched");
  for (let i = 0; i < 50 && document.activeElement !== next; i++) await settle(10);
  expect(document.activeElement).toBe(next);
});
