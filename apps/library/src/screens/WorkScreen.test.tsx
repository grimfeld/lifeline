// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { Route, Routes } from "react-router";
import { documentsWhere, patchDocument, putDocument } from "@lifeline/core";
import type { Part } from "@lifeline/parts";
import {
  click,
  control,
  has,
  peekTests,
  settle,
  show,
} from "@lifeline/parts/testing";
import { libraryApp } from "../index";
import { WorkScreen } from "./WorkScreen";

/** A Library Work page shows the open book in place of the cover while the work is in progress (ADR 0140). */
peekTests([libraryApp]);

const work = (fields: Record<string, unknown>) =>
  putDocument({
    type: "manga",
    title: "Vinland Saga",
    body: "",
    authors: [],
    engagement: "IN_PROGRESS",
    acquisition: "OWNED",
    slot: 0,
    addedOn: "2026-01-01",
    startedOn: "2026-11-01",
    partsTracked: true,
    size: 18,
    caughtUpPart: 3,
    ...fields,
  });

const page = (id: string) => (
  <Routes location={`/work/${id}`}>
    <Route path="/work/:id" element={<WorkScreen />} />
  </Routes>
);

async function until(check: () => boolean) {
  for (let i = 0; i < 100 && !check(); i++) await settle(10);
  return check();
}

/** The Parts section's button for Part `n` (named by its number, pressed once read). */
const sectionPart = (n: number) =>
  [...document.querySelectorAll<HTMLElement>("button[aria-pressed]")].find(
    (b) => b.textContent === String(n),
  );

it("a work in progress shows its player and the main button; the Parts section and the player stay in step", async () => {
  const { id } = await work({});
  await show(page(id));
  expect(await until(() => has("Chapter 6, not read", "button"))).toBe(true);
  expect(document.querySelector("[data-work-player]")).not.toBeNull();
  expect(has("Read Chapter 4", "button")).toBe(true);

  // Marked in the player: the Parts section follows.
  await click(control("Chapter 6, not read", "button"));
  expect(
    await until(() => sectionPart(6)?.getAttribute("aria-pressed") === "true"),
  ).toBe(true);

  // Marked in the Parts section: the player follows.
  await click(sectionPart(5)!);
  expect(await until(() => has("Chapter 5, read", "button"))).toBe(true);
  expect(
    (await documentsWhere<Part>("library_part", "work", id))
      .filter((p) => p.readOn)
      .map((p) => p.number)
      .sort(),
  ).toEqual([5, 6]);
});

it("finishing the work brings the plain cover back", async () => {
  const { id } = await work({});
  await show(page(id));
  expect(
    await until(() => !!document.querySelector("[data-work-player]")),
  ).toBe(true);
  await patchDocument(id, { engagement: "DONE" });
  expect(await until(() => !document.querySelector("[data-work-player]"))).toBe(
    true,
  );
  expect(has("Read Chapter 4", "button")).toBe(false);
});

it.each(["UNSTARTED", "DONE", "ABANDONED"])(
  "a work %s shows its plain cover, no player",
  async (engagement) => {
    const { id } = await work({ engagement });
    await show(page(id));
    expect(
      await until(
        () => has("Title", "textbox") || document.querySelector("h1") !== null,
      ),
    ).toBe(true);
    await settle(50);
    expect(document.querySelector("[data-work-player]")).toBeNull();
    expect(has(/^Chapter \d+, /)).toBe(false);
  },
);
