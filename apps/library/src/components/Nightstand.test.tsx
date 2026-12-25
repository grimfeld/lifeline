// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { addDays, putDocument, todayStr } from "@lifeline/core";
import { click, control, fill, has, peekTests, show, until } from "@lifeline/parts/testing";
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
  expect(old.textContent).not.toContain("buy this");
  const wanted = document.querySelector<HTMLElement>('[data-plank-work="Wanted one"]')!;
  expect(wanted.textContent).toContain("buy this");
  expect(wanted.querySelector("[data-stale]")).toBeNull();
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
