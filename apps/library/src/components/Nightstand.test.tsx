// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { addDays, documentsWhere, getDocument, putDocument, todayStr, type Document } from "@lifeline/core";
import type { Part } from "@lifeline/parts";
import { click, control, fill, has, offersAnotherDay, peekTests, settle, show, showWithToasts, until } from "@lifeline/parts/testing";
import { libraryApp } from "../index";
import { LibraryScreen } from "../screens/LibraryScreen";

/** The Nightstand on the Library's page (#807): one plank per medium, above the shelf controls, while nothing is filtered. */
peekTests([libraryApp]);

const work = (title: string, fields: Record<string, unknown> = {}) =>
  putDocument({ type: "book", title, body: "", authors: [], engagement: "UNSTARTED", acquisition: "OWNED", slot: 0, addedOn: "2026-01-01", slottedOn: todayStr(), liked: false, rating: 0, ...fields } as never);

/** The planks drawn, by medium, in order. */
const planks = () => [...document.querySelectorAll<HTMLElement>("[data-plank]")].map((p) => p.dataset.plank);

/** The medium chip named `label` (the type chips, each `aria-pressed`). */
const chip = (label: string) => [...document.querySelectorAll<HTMLElement>("button[aria-pressed]")].find((b) => b.textContent!.startsWith(label))!;

async function library() {
  await show(<LibraryScreen />);
  await until(() => planks().length > 0);
}

it("three planks stand above the shelf controls, each with its count, its works in slot order and a dashed place per free slot", async () => {
  await work("Second", { slot: 2 });
  await work("First", { slot: 1 });
  await work("Akira", { type: "manga", slot: 1 });
  await work("Not slotted");
  await library();
  expect(planks()).toEqual(["book", "comic", "manga"]);
  const books = document.querySelector<HTMLElement>('[data-plank="book"]')!;
  expect(books.textContent).toContain("Books 2 of 5");
  const opens = [...books.querySelectorAll("button")].map((b) => b.getAttribute("aria-label")).filter((n) => n?.startsWith("Open "));
  expect(opens).toEqual(["Open First", "Open Second"]);
  expect(books.textContent).not.toContain("Not slotted");
  // The free places: three, empty and dashed, not buttons.
  const free = [...books.querySelectorAll<HTMLElement>("[data-free-slot]")];
  expect(free.map((f) => f.dataset.freeSlot)).toEqual(["3", "4", "5"]);
  expect(free.every((f) => !f.querySelector("button") && f.textContent!.includes("free"))).toBe(true);
  // Above the shelf controls, and no tab.
  const shelf = control("Shelf", "radiogroup");
  expect(books.compareDocumentPosition(shelf) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(has(/^Nightstand/, "tab")).toBe(false);
});

it("a work on a plank shows its slot, its days in the slot (a warning from 60) and buy this when it is still wanted", async () => {
  await work("Old one", { slot: 1, slottedOn: addDays(todayStr(), -61) });
  await work("Wanted one", { slot: 2, acquisition: "WANTED" });
  await library();
  const old = document.querySelector<HTMLElement>('[data-plank-work="Old one"]')!;
  expect(old.textContent).toContain("#1");
  expect(old.textContent).toContain("61d");
  expect(old.querySelector("[data-stale]")).not.toBeNull();
  expect(old.textContent).toContain("61d in the slot, held too long");
  expect(old.textContent).not.toContain("buy this");
  const wanted = document.querySelector<HTMLElement>('[data-plank-work="Wanted one"]')!;
  expect(wanted.textContent).toContain("buy this");
  expect(wanted.querySelector("[data-stale]")).toBeNull();
  expect(wanted.textContent).not.toContain("held too long");
});

it("on a plank each Author link is its own line, 44 px tall, in a narrow container", async () => {
  const first = await putDocument({ type: "author", title: "Frank Herbert", body: "" } as never);
  const second = await putDocument({ type: "author", title: "Brian Herbert", body: "" } as never);
  await work("Dune", { slot: 1, authors: [first.id, second.id] });
  await library();
  await until(() => (onPlank("Dune")?.querySelectorAll("a").length ?? 0) === 2);
  const links = [...onPlank("Dune")!.querySelectorAll("a")];
  expect(links.map((a) => a.textContent)).toEqual(["Frank Herbert", "Brian Herbert"]);
  for (const a of links) expect([...a.classList]).toEqual(expect.arrayContaining(["cq-max-md:flex", "cq-max-md:min-h-11"]));
  // The clamp would cut a link's hit area off in a narrow container.
  expect([...links[0]!.parentElement!.classList]).not.toContain("line-clamp-2");
});

it("a shelf or a search hides the Nightstand; a medium keeps only its plank", async () => {
  await work("Dune", { slot: 1 });
  await library();
  expect(planks()).toEqual(["book", "comic", "manga"]);

  await click(chip("Manga"));
  expect(planks()).toEqual(["manga"]);
  await click(chip("All"));
  expect(planks()).toEqual(["book", "comic", "manga"]);

  await click(control(/^In progress/, "radio"));
  expect(planks()).toEqual([]);
  await click(control(/^All/, "radio"));
  expect(planks()).toEqual(["book", "comic", "manga"]);

  await fill("Search books", "dune");
  expect(planks()).toEqual([]);
  await fill("Search books", "  ");
  expect(planks()).toEqual(["book", "comic", "manga"]);
});

it("an empty Library shows its message and no planks", async () => {
  await show(<LibraryScreen />);
  expect(await until(() => document.body.textContent!.includes("The Library is empty"))).toBe(true);
  expect(planks()).toEqual([]);
});

// --- The main button under each work (#808), copying the Library's stage tests ---

/** The work on a plank whose title is `title`. */
const onPlank = (title: string) => document.querySelector<HTMLElement>(`[data-plank-work="${title}"]`);

/** The buttons under the work `title`, by name, its book ("Open …") and ⋯ left out: its main button, when it has one. */
const mainButtons = (title: string) =>
  [...(onPlank(title)?.querySelectorAll<HTMLElement>("button") ?? [])].filter((b) => {
    const name = b.getAttribute("aria-label") ?? b.textContent!.trim();
    return !name.startsWith("Open ") && name !== "More";
  });

/** Wait until the work `title` has one main button named `name`, and give it. */
async function mainButton(title: string, name: string) {
  await until(() => mainButtons(title).some((b) => b.textContent!.trim() === name));
  const found = mainButtons(title);
  expect(found.map((b) => b.textContent!.trim())).toEqual([name]);
  return found[0]!;
}

type Stored = { engagement: string; acquisition: string; startedOn: string; slot: number } & Document;

/** Wait until the work `id` as stored passes `ok`. */
async function storedWhen(id: string, ok: (w: Stored) => boolean) {
  for (let i = 0; i < 50 && !ok((await getDocument<Stored>(id))!); i++) await settle(10);
  return (await getDocument<Stored>(id))!;
}

it("a work in progress reads its next Part from the plank, as +1 does, and the button moves on to the one after", async () => {
  const { id } = await work("Vinland Saga", { type: "manga", slot: 1, engagement: "IN_PROGRESS", startedOn: "2026-11-01", partsTracked: true, size: 18, caughtUpPart: 11 });
  await library();
  await click(await mainButton("Vinland Saga", "Chapter 12"));
  const read = async () => (await documentsWhere<Part>("library_part", "work", id)).map((p) => [p.number, p.readOn]);
  await until(async () => (await read()).length > 0);
  expect(await read()).toEqual([[12, todayStr()]]);
  await mainButton("Vinland Saga", "Chapter 13");
});

it("a work in progress still to be bought reads its next Part too, not Got it", async () => {
  await work("Berserk", { type: "manga", slot: 1, engagement: "IN_PROGRESS", acquisition: "WANTED", partsTracked: true, size: 40, caughtUpPart: 2 });
  await library();
  await mainButton("Berserk", "Chapter 3");
});

it("a work in progress whose Parts aren't tracked finishes from the plank, with no finish sheet, and frees its slot", async () => {
  const { id } = await work("Dune", { slot: 1, engagement: "IN_PROGRESS", acquisition: "WANTED", startedOn: "2026-11-01", partsTracked: false });
  await library();
  await click(await mainButton("Dune", "Finish"));
  const done = await storedWhen(id, (w) => w.engagement === "DONE");
  expect([done.engagement, done.slot]).toEqual(["DONE", 0]);
  await settle(50);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

it("finishing from the plank offers Another day in its toast", async () => {
  await work("Dune", { slot: 1, engagement: "IN_PROGRESS", startedOn: "2026-11-01", partsTracked: false });
  await showWithToasts(<LibraryScreen />);
  await until(() => planks().length > 0);
  await click(await mainButton("Dune", "Finish"));
  expect(await until(offersAnotherDay)).toBe(true);
});

it("a work whose every known Part is read finishes from the plank", async () => {
  await work("Blame!", { type: "manga", slot: 1, engagement: "IN_PROGRESS", partsTracked: true, size: 10, caughtUpPart: 10 });
  await library();
  await mainButton("Blame!", "Finish");
});

it("a work not started and still to be bought offers Got it, which owns it", async () => {
  const { id } = await work("Wanted one", { slot: 1, acquisition: "WANTED", partsTracked: true, partCount: 20 });
  await library();
  await click(await mainButton("Wanted one", "Got it"));
  expect((await storedWhen(id, (w) => w.acquisition === "OWNED")).acquisition).toBe("OWNED");
  await mainButton("Wanted one", "Start");
});

it("a work not started offers Start, whether or not its Parts are tracked, which starts it", async () => {
  const { id } = await work("Tracked", { slot: 1, partsTracked: true, partCount: 20 });
  await work("Untracked", { slot: 2 });
  await library();
  await mainButton("Untracked", "Start");
  await click(await mainButton("Tracked", "Start"));
  const started = await storedWhen(id, (w) => w.engagement === "IN_PROGRESS");
  expect(started.startedOn).toBe(todayStr());
  await mainButton("Tracked", "Chapter 1");
});

it("a work done or dropped but still slotted has no main button, only its status and ⋯", async () => {
  await work("Read one", { slot: 1, engagement: "DONE" });
  await work("Dropped one", { slot: 2, engagement: "ABANDONED" });
  await library();
  await until(() => !!onPlank("Dropped one"));
  expect(mainButtons("Read one")).toEqual([]);
  expect(mainButtons("Dropped one")).toEqual([]);
  expect(onPlank("Read one")!.textContent).toContain("Read");
  expect(onPlank("Dropped one")!.textContent).toContain("Dropped");
  expect(onPlank("Read one")!.querySelector('[aria-label="More"]')).not.toBeNull();
});

it("⋯ holds Got it for a work in progress and Finish for one not started", async () => {
  await work("Reading", { slot: 1, engagement: "IN_PROGRESS", acquisition: "WANTED" });
  await work("Waiting", { slot: 2 });
  await library();
  await click(onPlank("Reading")!.querySelector<HTMLElement>('[aria-label="More"]')!);
  await until(() => has(/^Got it/, "menuitem"));
  expect(has(/^Got it/, "menuitem")).toBe(true);
  await click(control(/^Got it/, "menuitem"));
  await click(onPlank("Waiting")!.querySelector<HTMLElement>('[aria-label="More"]')!);
  await until(() => has("Finish", "menuitem"));
  expect(has("Finish", "menuitem")).toBe(true);
});
