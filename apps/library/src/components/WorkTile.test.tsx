// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import { addDays, putDocument, todayStr, useDocument } from "@lifeline/core";
import { anotherDay, click, control, has, offersAnotherDay, peekTests, settle, show, showWithToasts, stored, until } from "@lifeline/parts/testing";
import { libraryApp } from "../index";
import { normalize } from "../data/repo";
import type { Work } from "../domain/types";
import { LibraryScreen } from "../screens/LibraryScreen";
import { WorkTile } from "./WorkTile";

/** A Library tile (#805): its actions are always there and each does what it did under the old hover strip. */
peekTests([libraryApp]);

const book = (fields: Record<string, unknown> = {}) =>
  putDocument({ type: "book", title: "The Left Hand of Darkness", body: "", authors: [], engagement: "UNSTARTED", acquisition: "WANTED", slot: 0, addedOn: "2026-11-03", liked: false, rating: 0, ...fields });

/** The tile over the stored work, live as the Gallery draws it. */
function Live({ id, onOpen = () => {} }: { id: string; onOpen?: (w: Work) => void }) {
  const doc = useDocument(id);
  if (!doc) return null;
  const item = normalize(doc as unknown as Work);
  return <WorkTile item={item} all={[item]} next={null} today="2026-12-25" onOpen={onOpen} />;
}

it("Read, Bought and the heart are drawn without a hover, and each writes what it did before", async () => {
  const { id } = await book();
  await show(<Live id={id} />);
  expect(await until(() => has("Mark read", "button"))).toBe(true);

  await click(control("Bought it", "button"));
  expect(await until(async () => (await stored(id, "acquisition")) === "OWNED")).toBe(true);
  expect(await until(() => control("Owned — click to undo", "button").getAttribute("aria-pressed") === "true")).toBe(true);

  await click(control("Like", "button"));
  expect(await until(async () => (await stored(id, "liked")) === true)).toBe(true);

  await click(control("Mark read", "button"));
  expect(await until(async () => (await stored(id, "engagement")) === "DONE")).toBe(true);
  expect(await until(() => /Read \d+ [A-Z][a-z]{2}/.test(document.body.textContent!))).toBe(true);
});

it("Bought hides for a borrowed copy and for one that is gone", async () => {
  for (const acquisition of ["BORROWED", "GONE"]) {
    const { id } = await book({ acquisition });
    await show(<Live id={id} />);
    expect(await until(() => has("Mark read", "button"))).toBe(true);
    expect(has(/^Bought it$|^Owned/, "button")).toBe(false);
  }
});

it("⋯ opens today's menu", async () => {
  const { id } = await book();
  await show(<Live id={id} />);
  expect(await until(() => has("More", "button"))).toBe(true);
  await click(control("More", "button"));
  expect(await until(() => has(/^Slot it/, "menuitem"))).toBe(true);
  expect(has("Got it (owned)", "menuitem")).toBe(true);
});

it("pressing the work opens it, by a button named Open <title>; the status line and the stars show", async () => {
  const { id } = await book({ rating: 4 });
  const onOpen = vi.fn();
  await show(<Live id={id} onOpen={onOpen} />);
  expect(await until(() => has("Open The Left Hand of Darkness", "button"))).toBe(true);
  await click(control("Open The Left Hand of Darkness", "button"));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id }));
  expect(document.body.textContent).toContain("Added 3 Nov");
  expect(document.querySelector('[aria-label="4 stars"]')).not.toBeNull();
});

it("a dropped work is dimmed and its title struck through", async () => {
  const { id } = await book({ engagement: "ABANDONED" });
  await show(<Live id={id} />);
  expect(await until(() => document.body.textContent!.includes("Dropped"))).toBe(true);
  const title = [...document.querySelectorAll("p")].find((p) => p.textContent === "The Left Hand of Darkness");
  expect(title?.className).toContain("line-through");
  expect(control("Open The Left Hand of Darkness", "button").innerHTML).toContain("opacity-50");
});

it("the Gallery reads Parts once and says a tracked work's next Part", async () => {
  const { id } = await putDocument({ type: "manga", title: "Vinland Saga", body: "", authors: [], engagement: "IN_PROGRESS", acquisition: "OWNED", slot: 0, addedOn: "2026-01-01", startedOn: "2026-11-01", partsTracked: true, size: 18, caughtUpPart: 3 } as never);
  await putDocument({ type: "library_part", title: "", body: "", work: id, group: 0, number: 4, readOn: "2026-12-01" } as never);
  await show(<LibraryScreen />);
  expect(await until(() => document.body.textContent!.includes("Next: chapter 5"))).toBe(true);
});

it("the work is drawn as a book of its medium, its slot number on it, hidden from screen readers inside the Open button", async () => {
  const { id } = await putDocument({ type: "manga", title: "Vinland Saga", body: "", authors: [], engagement: "UNSTARTED", acquisition: "OWNED", slot: 2, addedOn: "2026-01-01", size: 1150, coverUrl: "" } as never);
  await show(<Live id={id} />);
  expect(await until(() => has("Open Vinland Saga", "button"))).toBe(true);
  const drawn = control("Open Vinland Saga", "button").querySelector<HTMLElement>("[data-drawn-book]")!;
  expect(drawn.dataset.type).toBe("manga");
  expect(drawn.dataset.cover).toBe("outline");
  expect(drawn.getAttribute("aria-hidden")).toBe("true");
  expect(drawn.textContent).toContain("#2");
  expect(drawn.querySelector<HTMLElement>("[data-page-edges]")!.style.width).toBe("14px");
});

describe("Another day (ADR 0142)", () => {
  it("Mark read on the tile offers Another day, which corrects the Finished day through the Library", async () => {
    const { id } = await book({ engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: addDays(todayStr(), -20) });
    await showWithToasts(<Live id={id} />);
    expect(await until(() => has("Mark read", "button"))).toBe(true);
    await click(control("Mark read", "button"));
    expect(await until(async () => (await stored(id, "finishedOn")) === todayStr())).toBe(true);
    const earlier = addDays(todayStr(), -3);
    await anotherDay(earlier);
    expect(await until(async () => (await stored(id, "finishedOn")) === earlier)).toBe(true);
    expect(await stored(id, "engagement")).toBe("DONE");
  });

  it("undoing Read on the tile offers none", async () => {
    const { id } = await book({ engagement: "DONE", acquisition: "OWNED", finishedOn: todayStr() });
    await showWithToasts(<Live id={id} />);
    expect(await until(() => has("Read — click to undo", "button"))).toBe(true);
    await click(control("Read — click to undo", "button"));
    expect(await until(async () => (await stored(id, "engagement")) !== "DONE")).toBe(true);
    await settle(50);
    expect(offersAnotherDay()).toBe(false);
  });

  it("Finish from a slotted work's ⋯ menu offers Another day; Abandon offers none", async () => {
    const { id } = await book({ engagement: "IN_PROGRESS", acquisition: "OWNED", slot: 1, startedOn: "2026-11-01" });
    await showWithToasts(<Live id={id} />);
    expect(await until(() => has("More", "button"))).toBe(true);
    await click(control("More", "button"));
    await click(control("Finish", "menuitem"));
    expect(await until(offersAnotherDay)).toBe(true);

    const other = (await book({ title: "Dune", engagement: "IN_PROGRESS", acquisition: "OWNED", slot: 2, startedOn: "2026-11-01" })).id;
    await showWithToasts(<Live id={other} />);
    expect(await until(() => has("More", "button"))).toBe(true);
    await click(control("More", "button"));
    await click(control("Abandon", "menuitem"));
    expect(await until(async () => (await stored(other, "engagement")) === "ABANDONED")).toBe(true);
    expect(offersAnotherDay()).toBe(false);
  });
});
