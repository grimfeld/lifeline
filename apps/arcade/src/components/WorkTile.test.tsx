// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { putDocument, useDocument } from "@lifeline/core";
import { click, control, has, offersAnotherDay, peekTests, show, showWithToasts, stored, until } from "@lifeline/parts/testing";
import { arcadeApp } from "../index";
import { normalize } from "../data/repo";
import type { Work } from "../domain/types";
import { WorkTile } from "./WorkTile";

/** An Arcade tile (#813): a game case and the status line; ⋯ always in view. */
peekTests([arcadeApp]);

const game = (fields: Record<string, unknown> = {}) =>
  putDocument({ type: "game", title: "Outer Wilds", body: "", creator: "Mobius", year: 2019, engagement: "UNSTARTED", acquisition: "WANTED", addedOn: "2026-11-03", coverUrl: "", ...fields });

/** The tile over the stored work, live as the Gallery draws it. */
function Live({ id, onOpen = () => {} }: { id: string; onOpen?: (w: Work) => void }) {
  const doc = useDocument(id);
  if (!doc) return null;
  return <WorkTile item={normalize(doc as unknown as Work)} today="2026-12-25" onOpen={onOpen} />;
}

it("⋯ opens the Work page's menu, and its moves write to the game", async () => {
  const { id } = await game();
  await show(<Live id={id} />);
  expect(await until(() => has("More", "button"))).toBe(true);
  await click(control("More", "button"));
  expect(await until(() => has("Start", "menuitem"))).toBe(true);
  for (const item of ["Got it (owned)", "Gone (sold / returned / given away)", "Delete"]) expect(has(item, "menuitem"), item).toBe(true);
  await click(control("Start", "menuitem"));
  expect(await until(async () => (await stored(id, "engagement")) === "IN_PROGRESS")).toBe(true);
  expect(await until(() => document.querySelector('[data-tile-status="IN_PROGRESS"]')?.textContent === "Playing")).toBe(true);
});

it("pressing the work opens it, by a button named Open <title>; the case, developer, year and status line show", async () => {
  const { id } = await game();
  const onOpen = vi.fn();
  await show(<Live id={id} onOpen={onOpen} />);
  expect(await until(() => has("Open Outer Wilds", "button"))).toBe(true);
  await click(control("Open Outer Wilds", "button"));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id }));
  expect(control("Open Outer Wilds", "button").querySelector("[data-drawn-case]")).not.toBeNull();
  expect(document.body.textContent).toContain("Mobius · 2019");
  expect(document.body.textContent).toContain("Added 3 Nov");
});

it("Finish from the ⋯ menu offers Another day; Start offers none", async () => {
  const { id } = await game({ engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: "2026-11-01" });
  await showWithToasts(<Live id={id} />);
  expect(await until(() => has("More", "button"))).toBe(true);
  await click(control("More", "button"));
  await click(control("Finish", "menuitem"));
  expect(await until(offersAnotherDay)).toBe(true);

  const other = (await game({ title: "Celeste", acquisition: "OWNED" })).id;
  await showWithToasts(<Live id={other} />);
  expect(await until(() => has("More", "button"))).toBe(true);
  await click(control("More", "button"));
  await click(control("Start", "menuitem"));
  expect(await until(async () => (await stored(other, "engagement")) === "IN_PROGRESS")).toBe(true);
  expect(offersAnotherDay()).toBe(false);
});
