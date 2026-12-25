// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { putDocument, useDocument } from "@lifeline/core";
import { click, control, has, peekTests, show, stored, until } from "@lifeline/parts/testing";
import { cinemaApp } from "../index";
import { normalize } from "../data/repo";
import type { Work } from "../domain/types";
import { CinemaScreen } from "../screens/CinemaScreen";
import { WorkTile } from "./WorkTile";

/** A Cinema tile (#809): a lit poster, the status line and the stars; Watched, the heart and ⋯ always in view. */
peekTests([cinemaApp]);

const film = (fields: Record<string, unknown> = {}) =>
  putDocument({ type: "movie", title: "Stalker", body: "", creator: "Andrei Tarkovsky", year: 1979, engagement: "UNSTARTED", addedOn: "2026-11-03", liked: false, rating: 0, coverUrl: "", ...fields });

/** The tile over the stored work, live as the Gallery draws it. */
function Live({ id, onOpen = () => {} }: { id: string; onOpen?: (w: Work) => void }) {
  const doc = useDocument(id);
  if (!doc) return null;
  return <WorkTile item={normalize(doc as unknown as Work)} run={undefined} today="2026-12-25" onOpen={onOpen} />;
}

it("Watched and the heart are drawn without a hover, and each writes what it did before", async () => {
  const { id } = await film();
  await show(<Live id={id} />);
  expect(await until(() => has("Mark watched", "button"))).toBe(true);

  await click(control("Like", "button"));
  expect(await until(async () => (await stored(id, "liked")) === true)).toBe(true);
  expect(await until(() => control("Liked — click to unlike", "button").getAttribute("aria-pressed") === "true")).toBe(true);

  await click(control("Mark watched", "button"));
  expect(await until(async () => (await stored(id, "engagement")) === "DONE")).toBe(true);
  expect(await until(() => /Watched \d+ [A-Z][a-z]{2}/.test(document.body.textContent!))).toBe(true);
  expect(control("Watched — click to undo", "button").getAttribute("aria-pressed")).toBe("true");
});

it("⋯ opens today's menu, every item still there", async () => {
  const { id } = await film();
  await show(<Live id={id} />);
  expect(await until(() => has("More", "button"))).toBe(true);
  await click(control("More", "button"));
  expect(await until(() => has("Start", "menuitem"))).toBe(true);
  for (const item of ["Mark watched", "Add to playlist…", "Delete"]) expect(has(item, "menuitem"), item).toBe(true);
});

it("pressing the work opens it, by a button named Open <title>; the director, year, status line and stars show", async () => {
  const { id } = await film({ rating: 4 });
  const onOpen = vi.fn();
  await show(<Live id={id} onOpen={onOpen} />);
  expect(await until(() => has("Open Stalker", "button"))).toBe(true);
  await click(control("Open Stalker", "button"));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id }));
  expect(document.body.textContent).toContain("Andrei Tarkovsky · 1979");
  expect(document.body.textContent).toContain("Added 3 Nov");
  expect(document.querySelector('[aria-label="4 stars"]')).not.toBeNull();
});

it("the work is drawn as a poster, hidden from screen readers inside the Open button; a missing cover, its outline", async () => {
  const { id } = await film();
  await show(<Live id={id} />);
  expect(await until(() => has("Open Stalker", "button"))).toBe(true);
  const drawn = control("Open Stalker", "button").querySelector<HTMLElement>("[data-drawn-poster]")!;
  expect(drawn.getAttribute("aria-hidden")).toBe("true");
  expect(drawn.dataset.cover).toBe("outline");
});

it("a dropped work is dimmed and its title struck through", async () => {
  const { id } = await film({ engagement: "ABANDONED" });
  await show(<Live id={id} />);
  expect(await until(() => document.body.textContent!.includes("Dropped"))).toBe(true);
  const title = [...document.querySelectorAll("p")].find((p) => p.textContent === "Stalker");
  expect(title?.className).toContain("line-through");
  expect(control("Open Stalker", "button").innerHTML).toContain("opacity-50");
});

it("the Gallery reads Parts once: a series in progress says its next episode, its strip filled as far as watched", async () => {
  const { id } = await putDocument({ type: "series", title: "Derry Girls", body: "", creator: "", engagement: "IN_PROGRESS", addedOn: "2026-01-01", startedOn: "2026-11-01", partsTracked: true, caughtUpGroup: 1, caughtUpPart: 6 } as never);
  await putDocument({ type: "cinema_group", title: "", body: "", work: id, number: 1, name: "", size: 6, firstPart: 0 } as never);
  await putDocument({ type: "cinema_group", title: "", body: "", work: id, number: 2, name: "", size: 6, firstPart: 0 } as never);
  await putDocument({ type: "cinema_part", title: "", body: "", work: id, group: 2, number: 1, name: "", readOn: "2026-12-01" } as never);
  await show(<CinemaScreen />);
  expect(await until(() => document.body.textContent!.includes("Next: S2E2"))).toBe(true);
  const fills = [...document.querySelectorAll<HTMLElement>("[data-work-tile] [data-strip] i")].map((i) => i.style.width);
  expect(fills).toEqual(["100%", "17%"]);
});
