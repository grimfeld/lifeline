// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { documentsWhere, putDocument, todayStr } from "@lifeline/core";
import { DeckPlayer, Stage, type Part } from "@lifeline/parts";
import { click, control, has, peekTests, settle, show } from "@lifeline/parts/testing";
import { discothequeApp } from "./index";
import { useDiscothequeStage } from "./stage";

/** The Discotheque hands its works in progress to Culture's stage (ADR 0140). */
peekTests([discothequeApp]);

function OnStage() {
  return <Stage works={useDiscothequeStage()} />;
}

const work = (type: string, title: string, fields: Record<string, unknown> = {}) =>
  putDocument({ type, title, body: "", creator: "", engagement: "IN_PROGRESS", startedOn: "2026-11-01", addedOn: "2026-01-01", ...fields });

async function drawn(name: string) {
  for (let i = 0; i < 100 && !has(name, "button"); i++) await settle(10);
  return control(name, "button");
}

it("an album's main button hears its next Track", async () => {
  const { id } = await work("music", "Blue", { partsTracked: true, size: 10, caughtUpPart: 3 });
  await show(<OnStage />);
  await click(await drawn("Hear Track 4"));
  const read = async () => (await documentsWhere<Part>("discotheque_part", "work", id)).map((p) => [p.number, p.readOn]);
  // The click starts the write; the store answers it later.
  for (let i = 0; i < 50 && !(await read()).length; i++) await settle(10);
  expect(await read()).toEqual([[4, todayStr()]]);
});

/** The stage as Culture draws it, with the deck for albums. */
function DeckOnStage() {
  return <Stage works={useDiscothequeStage()} players={{ music: DeckPlayer }} />;
}

/** Wait until the Tracks of `id` heard on a day of their own are `keys` ("0:4"). */
async function heardDays(id: string, keys: string[]) {
  const days = async () => (await documentsWhere<Part>("discotheque_part", "work", id)).filter((p) => p.readOn).map((p) => `${p.group}:${p.number}`).sort();
  for (let i = 0; i < 50 && JSON.stringify(await days()) !== JSON.stringify(keys); i++) await settle(10);
  return days();
}

it("a Track beside the record marks it, and unmarks it once marked on a day of its own", async () => {
  const { id } = await work("music", "Blue", { partsTracked: true, size: 10, caughtUpPart: 3 });
  await show(<DeckOnStage />);
  const four = await drawn("Track 4, not heard");
  expect(four.hasAttribute("aria-pressed")).toBe(false);
  expect(four.hasAttribute("aria-haspopup")).toBe(false);
  await click(four);
  expect(await heardDays(id, ["0:4"])).toEqual(["0:4"]);
  await click(await drawn("Track 4, heard"));
  expect(await heardDays(id, [])).toEqual([]);
  await drawn("Track 4, not heard");
});

it("a named Track is named by its number, state and name", async () => {
  const { id } = await work("music", "Blue", { partsTracked: true, size: 10, caughtUpPart: 3 });
  await putDocument({ type: "discotheque_part", title: "", body: "", work: id, group: 0, number: 4, name: "So What", readOn: "", liked: false, rating: 0 });
  await show(<DeckOnStage />);
  const four = await drawn("Track 4, not heard, So What");
  expect(four.textContent).toContain("So What");
  await drawn("Track 5, not heard");
});

it("a Track covered by Caught up to opens its Part dialog from the deck", async () => {
  await work("music", "Blue", { partsTracked: true, size: 10, caughtUpPart: 3 });
  await show(<DeckOnStage />);
  const three = await drawn("Track 3, heard");
  expect(three.getAttribute("aria-haspopup")).toBe("dialog");
  await click(three);
  for (let i = 0; i < 50 && !document.querySelector('[role="dialog"]'); i++) await settle(10);
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Track 3");
});

it("an album whose Tracks aren't tracked is a record on the deck with no Tracks", async () => {
  await work("music", "Hejira", { partsTracked: false });
  await show(<DeckOnStage />);
  await drawn("Finish");
  expect(document.querySelector('[data-player="deck"]')).not.toBeNull();
  expect(has(/^Track \d+, /)).toBe(false);
});

it("an album with no cover labels its record with the title's initials, and turns only when motion is allowed", async () => {
  await work("music", "Kind of Blue", { partsTracked: false });
  await show(<DeckOnStage />);
  await drawn("Finish");
  const record = document.querySelector("[data-record]")!;
  expect(record.textContent).toBe("KB");
  expect(record.classList.contains("motion-safe:animate-record-turn")).toBe(true);
  expect(record.classList.contains("animate-record-turn")).toBe(false);
});

it("hearing a Disc's last Track keeps keyboard focus in the deck, on the next Disc's first", async () => {
  const { id } = await work("music", "Blue", { partsTracked: true, caughtUpGroup: 1, caughtUpPart: 2 });
  for (const number of [1, 2]) await putDocument({ type: "discotheque_group", title: "", body: "", work: id, number, name: "", size: 3, firstPart: 0, liked: false, rating: 0 });
  await show(<DeckOnStage />);
  const last = await drawn("Disc 1 · Track 3, not heard");
  last.focus();
  await click(last);
  const next = await drawn("Disc 2 · Track 1, not heard");
  for (let i = 0; i < 50 && document.activeElement !== next; i++) await settle(10);
  expect(document.activeElement).toBe(next);
});
