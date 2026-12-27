// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { addDays, documentsWhere, getDocument, putDocument, todayStr, type Document } from "@lifeline/core";
import { BookPlayer, Stage, type Part } from "@lifeline/parts";
import { click, control, datePicker, has, peekTests, pickDay, settle, show, until } from "@lifeline/parts/testing";
import { libraryApp } from "./index";
import { useLibraryStage, useLibraryWaiting } from "./stage";

/** The Library hands its works in progress to Culture's stage (ADR 0140); the stage reads the next Part as "+1" does. */
peekTests([libraryApp]);

function LibraryOnStage() {
  return <Stage works={useLibraryStage()} />;
}

const work = (title: string, fields: Record<string, unknown>) =>
  putDocument({ type: "manga", title, body: "", authors: [], engagement: "IN_PROGRESS", acquisition: "OWNED", slot: 0, addedOn: "2026-01-01", ...fields });

/** Wait for the control named `name` to be drawn (the store answers after the first draw). */
async function drawn(name: string | RegExp, role = "button") {
  for (let i = 0; i < 100 && !has(name, role); i++) await settle(10);
  return control(name, role);
}

it("the main button reads the next Part, and the stage moves on to the one after", async () => {
  const { id } = await work("Vinland Saga", { startedOn: "2026-11-01", partsTracked: true, size: 18, caughtUpPart: 11 });
  await show(<LibraryOnStage />);
  const main = await drawn("Read Chapter 12");
  expect(document.body.textContent).toContain("11 of 18 chapters");
  await click(main);
  const read = async () => (await documentsWhere<Part>("library_part", "work", id)).map((p) => [p.number, p.readOn]);
  // The click starts the write; the store answers it later.
  await until(async () => (await read()).length > 0);
  expect(await read()).toEqual([[12, todayStr()]]);
  await drawn("Read Chapter 13");
  expect(document.body.textContent).toContain("12 of 18 chapters");
});

it("a work whose Parts aren't tracked finishes from its main button", async () => {
  const { id } = await work("Blame!", { startedOn: "2026-11-01", partsTracked: false, size: 10 });
  await show(<LibraryOnStage />);
  await click(await drawn("Finish"));
  for (let i = 0; i < 50 && (await getDocument<{ engagement: string } & Document>(id))?.engagement !== "DONE"; i++) await settle(10);
  expect((await getDocument<{ engagement: string } & Document>(id))?.engagement).toBe("DONE");
});

it("the strip lists every work in progress, latest started first, and puts the chosen one on the stage", async () => {
  await work("Older", { startedOn: "2026-10-01" });
  await work("Newer", { startedOn: "2026-12-01" });
  await show(<LibraryOnStage />);
  const newer = await drawn("Newer, reading");
  const older = control("Older, reading", "button");
  expect(newer.getAttribute("aria-pressed")).toBe("true");
  expect(older.getAttribute("aria-pressed")).toBe("false");
  expect(document.querySelector("h2")?.textContent).toBe("Newer");
  await click(older);
  expect(older.getAttribute("aria-pressed")).toBe("true");
  expect(document.querySelector("h2")?.textContent).toBe("Older");
});

function LibraryEmptyStage() {
  return <Stage works={[]} waiting={useLibraryWaiting()} />;
}

it("with nothing in progress, the empty stage offers the Nightstand first, then the oldest waiting, and starts the one chosen", async () => {
  await work("Oldest", { engagement: "UNSTARTED", addedOn: "2020-01-01" });
  const { id } = await work("Slotted", { type: "book", engagement: "UNSTARTED", addedOn: "2026-06-01", slot: 1, slottedOn: "2026-06-02" });
  await work("Newest", { engagement: "UNSTARTED", addedOn: "2026-12-01" });
  await work("Later", { engagement: "UNSTARTED", addedOn: "2026-12-20" });
  await work("Read", { engagement: "DONE", addedOn: "2019-01-01" });
  await show(<LibraryEmptyStage />);
  await drawn("Start Slotted");
  expect([...document.querySelectorAll('[aria-label^="Start "]')].map((b) => b.getAttribute("aria-label"))).toEqual(["Start Slotted", "Start Oldest", "Start Newest"]);
  await click(control("Start Slotted", "button"));
  for (let i = 0; i < 50 && (await getDocument<{ engagement: string } & Document>(id))?.engagement !== "IN_PROGRESS"; i++) await settle(10);
  expect((await getDocument<{ engagement: string; startedOn: string } & Document>(id))?.startedOn).toBe(todayStr());
});

/** The stage as Culture draws it, with the open-book player for the Library's media. */
function BooksOnStage() {
  return <Stage works={useLibraryStage()} players={{ book: BookPlayer, comic: BookPlayer, manga: BookPlayer }} />;
}

/** Wait until the Parts of `id` read on a day of their own are `numbers`. */
async function readDays(id: string, numbers: number[]) {
  const days = async () => (await documentsWhere<Part>("library_part", "work", id)).filter((p) => p.readOn).map((p) => p.number).sort((a, b) => a - b);
  for (let i = 0; i < 50 && JSON.stringify(await days()) !== JSON.stringify(numbers); i++) await settle(10);
  return days();
}

it("a Part in the open book marks it, and unmarks it once marked on a day of its own", async () => {
  const { id } = await work("Vinland Saga", { startedOn: "2026-11-01", partsTracked: true, size: 18, caughtUpPart: 3 });
  await show(<BooksOnStage />);
  const six = await drawn("Chapter 6, not read");
  // The name says read or not; a toggle state beside it would say it twice.
  expect(six.hasAttribute("aria-pressed")).toBe(false);
  expect(six.hasAttribute("aria-haspopup")).toBe(false);
  await click(six);
  expect(await readDays(id, [6])).toEqual([6]);
  await click(await drawn("Chapter 6, read"));
  expect(await readDays(id, [])).toEqual([]);
  await drawn("Chapter 6, not read");
});

it("a Part covered by Caught up to opens its Part dialog from the open book", async () => {
  await work("Vinland Saga", { startedOn: "2026-11-01", partsTracked: true, size: 18, caughtUpPart: 3 });
  await show(<BooksOnStage />);
  const three = await drawn("Chapter 3, read");
  expect(three.getAttribute("aria-haspopup")).toBe("dialog");
  expect(three.hasAttribute("aria-pressed")).toBe(false);
  await click(three);
  for (let i = 0; i < 50 && !document.querySelector('[role="dialog"]'); i++) await settle(10);
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Chapter 3");
});

it("a work whose Parts aren't tracked shows no Part in the open book", async () => {
  await work("Blame!", { startedOn: "2026-11-01", partsTracked: false, size: 10 });
  await show(<BooksOnStage />);
  await drawn("Finish");
  expect(has(/^Chapter \d+, /)).toBe(false);
});

it("a manga opens from the right, a book from the left", async () => {
  await work("Vinland Saga", { startedOn: "2026-12-01", partsTracked: true, size: 18 });
  await putDocument({ type: "book", title: "Middlemarch", body: "", authors: [], engagement: "IN_PROGRESS", acquisition: "OWNED", slot: 0, addedOn: "2026-01-01", startedOn: "2026-11-01", partsTracked: true, partCount: 86 });
  await show(<BooksOnStage />);
  await drawn("Chapter 1, not read");
  expect(document.querySelector("[data-mirrored]")).not.toBeNull();
  await click(control("Middlemarch, reading", "button"));
  await drawn("Chapter 1, not read");
  expect(document.body.textContent).toContain("Middlemarch");
  expect(document.querySelector("[data-mirrored]")).toBeNull();
});

type Stored = { engagement: string; startedOn: string; finishedOn: string; slot: number; rating: number; liked: boolean } & Document;

/** Wait until the work `id` as stored passes `ok`. */
async function storedWhen(id: string, ok: (w: Stored) => boolean) {
  for (let i = 0; i < 50 && !ok((await getDocument<Stored>(id))!); i++) await settle(10);
  return (await getDocument<Stored>(id))!;
}

it("finishing from the stage opens the finish sheet, whose heart and stars are kept on the work", async () => {
  const { id } = await work("Blame!", { startedOn: "2026-11-01", partsTracked: false, size: 10 });
  await show(<LibraryOnStage />);
  await click(await drawn("Finish"));
  expect((await storedWhen(id, (w) => w.engagement === "DONE")).finishedOn).toBe(todayStr());
  const sheet = document.querySelector('[role="dialog"]');
  expect(sheet?.textContent).toContain("Blame!");
  // Finished today, and moved to another day from the sheet through the Library's operation.
  expect(datePicker("Read").getAttribute("aria-label")).not.toContain("No date");
  await pickDay("Read", addDays(todayStr(), -1));
  expect((await storedWhen(id, (w) => w.finishedOn !== todayStr())).finishedOn).toBe(addDays(todayStr(), -1));
  await click(control("Like", "button"));
  await click(control("5 stars", "radio"));
  const marked = await storedWhen(id, (w) => w.rating === 5 && w.liked);
  expect([marked.liked, marked.rating]).toEqual([true, 5]);
  await click(control("Close", "button"));
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

it("Not done yet puts a slotted work back in progress with its started day, and leaves its slot free", async () => {
  const { id } = await work("Dune", { type: "book", startedOn: "2026-11-01", partsTracked: false, slot: 1, slottedOn: "2026-10-01" });
  await show(<LibraryOnStage />);
  await click(await drawn("Finish"));
  await storedWhen(id, (w) => w.engagement === "DONE");
  await click(control("Not done yet", "button"));
  const back = await storedWhen(id, (w) => w.engagement === "IN_PROGRESS");
  expect([back.engagement, back.startedOn, back.finishedOn, back.slot]).toEqual(["IN_PROGRESS", "2026-11-01", "", 0]);
  await drawn("Dune, reading");
});

it("Not done yet keeps a work with no started day in progress", async () => {
  const { id } = await work("Dune", { type: "book", startedOn: "", partsTracked: false });
  await show(<LibraryOnStage />);
  await click(await drawn("Finish"));
  await storedWhen(id, (w) => w.engagement === "DONE");
  await click(control("Not done yet", "button"));
  const back = await storedWhen(id, (w) => w.engagement !== "DONE");
  expect([back.engagement, back.finishedOn]).toEqual(["IN_PROGRESS", ""]);
});

it("the ⋯ menu tracks the Parts of a work that doesn't track them, and then drops the offer", async () => {
  const { id } = await work("Blame!", { startedOn: "2026-11-01", partsTracked: false, size: 10 });
  await show(<LibraryOnStage />);
  await click(await drawn("More actions"));
  await click(await drawn("Track chapters", "menuitem"));
  await drawn("Read Chapter 1");
  expect((await getDocument<{ partsTracked: boolean } & Document>(id))?.partsTracked).toBe(true);
  await click(control("More actions", "button"));
  await drawn("Delete", "menuitem");
  expect(has("Track chapters", "menuitem")).toBe(false);
});
