// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import { addDays, putDocument, todayStr, useDocument } from "@lifeline/core";
import { anotherDay, click, control, has, offersAnotherDay, peekTests, settle, show, showWithToasts, stored, until } from "@lifeline/parts/testing";
import { discothequeApp } from "../index";
import { normalize } from "../data/repo";
import type { Work } from "../domain/types";
import { DiscothequeScreen } from "../screens/DiscothequeScreen";
import { WorkTile } from "./WorkTile";

/** A Discotheque tile (#809): a sleeve with its record showing, the status line and the stars; Listened, the heart and ⋯ always in view. */
peekTests([discothequeApp]);

const album = (fields: Record<string, unknown> = {}) =>
  putDocument({ type: "music", title: "Blue", body: "", creator: "Joni Mitchell", year: 1971, engagement: "UNSTARTED", addedOn: "2026-11-03", liked: false, rating: 0, coverUrl: "", ...fields });

/** The tile over the stored work, live as the Gallery draws it. */
function Live({ id, onOpen = () => {} }: { id: string; onOpen?: (w: Work) => void }) {
  const doc = useDocument(id);
  if (!doc) return null;
  return <WorkTile item={normalize(doc as unknown as Work)} run={undefined} today="2026-12-25" onOpen={onOpen} />;
}

it("Listened and the heart are drawn without a hover, and each writes what it did before", async () => {
  const { id } = await album();
  await show(<Live id={id} />);
  expect(await until(() => has("Mark listened", "button"))).toBe(true);

  await click(control("Like", "button"));
  expect(await until(async () => (await stored(id, "liked")) === true)).toBe(true);
  expect(await until(() => control("Liked — click to unlike", "button").getAttribute("aria-pressed") === "true")).toBe(true);

  await click(control("Mark listened", "button"));
  expect(await until(async () => (await stored(id, "engagement")) === "DONE")).toBe(true);
  expect(await until(() => /Listened \d+ [A-Z][a-z]{2}/.test(document.body.textContent!))).toBe(true);
  expect(control("Listened — click to undo", "button").getAttribute("aria-pressed")).toBe("true");
});

it("⋯ opens today's menu, every item still there", async () => {
  const { id } = await album();
  await show(<Live id={id} />);
  expect(await until(() => has("More", "button"))).toBe(true);
  await click(control("More", "button"));
  expect(await until(() => has("Start", "menuitem"))).toBe(true);
  for (const item of ["Mark listened", "Add to playlist…", "Delete"]) expect(has(item, "menuitem"), item).toBe(true);
});

it("pressing the work opens it, by a button named Open <title>; the artist, year, status line and stars show", async () => {
  const { id } = await album({ rating: 5 });
  const onOpen = vi.fn();
  await show(<Live id={id} onOpen={onOpen} />);
  expect(await until(() => has("Open Blue", "button"))).toBe(true);
  await click(control("Open Blue", "button"));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id }));
  expect(document.body.textContent).toContain("Joni Mitchell · 1971");
  expect(document.body.textContent).toContain("Added 3 Nov");
  expect(document.querySelector('[aria-label="5 stars"]')).not.toBeNull();
});

it("the work is drawn as a sleeve, hidden from screen readers inside the Open button; in progress its record stands further out", async () => {
  const { id } = await album();
  await show(<Live id={id} />);
  expect(await until(() => has("Open Blue", "button"))).toBe(true);
  const drawn = () => control("Open Blue", "button").querySelector<HTMLElement>("[data-drawn-sleeve]")!;
  expect(drawn().getAttribute("aria-hidden")).toBe("true");
  expect(drawn().dataset.cover).toBe("outline");
  expect(drawn().dataset.record).toBe("in");
  const { id: playing } = await album({ title: "Hejira", engagement: "IN_PROGRESS", startedOn: "2026-12-01" });
  await show(<Live id={playing} />);
  expect(await until(() => has("Open Hejira", "button"))).toBe(true);
  expect(control("Open Hejira", "button").querySelector<HTMLElement>("[data-drawn-sleeve]")!.dataset.record).toBe("out");
});

it("a dropped work is dimmed and its title struck through", async () => {
  const { id } = await album({ engagement: "ABANDONED" });
  await show(<Live id={id} />);
  expect(await until(() => document.body.textContent!.includes("Dropped"))).toBe(true);
  const title = [...document.querySelectorAll("p")].find((p) => p.textContent === "Blue");
  expect(title?.className).toContain("line-through");
  expect(control("Open Blue", "button").innerHTML).toContain("opacity-50");
});

it("the Gallery reads Parts once and says an album's next track", async () => {
  const { id } = await putDocument({ type: "music", title: "Blue", body: "", creator: "", engagement: "IN_PROGRESS", addedOn: "2026-01-01", startedOn: "2026-11-01", partsTracked: true, size: 10, caughtUpPart: 3 } as never);
  await putDocument({ type: "discotheque_part", title: "", body: "", work: id, group: 0, number: 4, name: "", readOn: "2026-12-01" } as never);
  await show(<DiscothequeScreen />);
  expect(await until(() => document.body.textContent!.includes("Next: track 5"))).toBe(true);
});

describe("Another day (ADR 0142)", () => {
  it("Mark listened on the tile offers Another day, which corrects the Finished day through the Discotheque", async () => {
    const { id } = await album({ engagement: "IN_PROGRESS", startedOn: addDays(todayStr(), -20) });
    await showWithToasts(<Live id={id} />);
    expect(await until(() => has("Mark listened", "button"))).toBe(true);
    await click(control("Mark listened", "button"));
    expect(await until(async () => (await stored(id, "finishedOn")) === todayStr())).toBe(true);
    const earlier = addDays(todayStr(), -3);
    await anotherDay(earlier);
    expect(await until(async () => (await stored(id, "finishedOn")) === earlier)).toBe(true);
    expect(await stored(id, "engagement")).toBe("DONE");
  });

  it("undoing Listened on the tile offers none", async () => {
    const { id } = await album({ engagement: "DONE", finishedOn: todayStr() });
    await showWithToasts(<Live id={id} />);
    expect(await until(() => has("Listened — click to undo", "button"))).toBe(true);
    await click(control("Listened — click to undo", "button"));
    expect(await until(async () => (await stored(id, "engagement")) !== "DONE")).toBe(true);
    await settle(50);
    expect(offersAnotherDay()).toBe(false);
  });

  it.each(["Mark listened", "Finish"])("%s from the ⋯ menu offers Another day", async (item) => {
    const { id } = await album({ engagement: "IN_PROGRESS", startedOn: "2026-11-01" });
    await showWithToasts(<Live id={id} />);
    expect(await until(() => has("More", "button"))).toBe(true);
    await click(control("More", "button"));
    await click(control(item, "menuitem"));
    expect(await until(offersAnotherDay)).toBe(true);
  });

  it("Start from the ⋯ menu offers none", async () => {
    const { id } = await album();
    await showWithToasts(<Live id={id} />);
    expect(await until(() => has("More", "button"))).toBe(true);
    await click(control("More", "button"));
    await click(control(/^Start/, "menuitem"));
    expect(await until(async () => (await stored(id, "engagement")) === "IN_PROGRESS")).toBe(true);
    expect(offersAnotherDay()).toBe(false);
  });
});
