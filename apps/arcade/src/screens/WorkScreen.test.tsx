// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { Route, Routes } from "react-router";
import { getDocument, patchDocument, putDocument } from "@lifeline/core";
import { click, control, has, offersAnotherDay, peekTests, pickDay, settle, show, showWithToasts, until } from "@lifeline/parts/testing";
import type { Work } from "../domain/types";
import { arcadeApp } from "../index";
import { WorkScreen } from "./WorkScreen";

/** A Work page shows the work's Player in place of the cover while it is in progress, and the plain cover otherwise (ADR 0140). */
peekTests([arcadeApp]);

const work = (fields: Record<string, unknown> = {}) =>
  putDocument({ type: "game", title: "A work", body: "", creator: "", engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: "2026-11-01", addedOn: "2026-01-01", ...fields });

const page = (id: string) => (
  <Routes location={`/work/${id}`}>
    <Route path="/work/:id" element={<WorkScreen />} />
  </Routes>
);

const player = () => document.querySelector('[data-work-player] [data-player="handheld"]');

it("a work in progress shows its player with the main button, until it is finished", async () => {
  const { id } = await work();
  await show(page(id));
  expect(await until(() => !!player())).toBe(true);
  expect(has("Finish", "button")).toBe(true);
  await patchDocument(id, { engagement: "DONE" });
  expect(await until(() => !player())).toBe(true);
  expect(document.querySelector("[data-work-player]")).toBeNull();
});

it("finishing a game from its page's player offers Another day, not the stage's Undo", async () => {
  const { id } = await work();
  await showWithToasts(page(id));
  expect(await until(() => !!player())).toBe(true);
  await click(control("Finish", "button"));
  expect(await until(offersAnotherDay)).toBe(true);
  expect(has("Undo", "button")).toBe(false);
});

it.each(["UNSTARTED", "DONE", "ABANDONED"])("a work %s shows its plain cover, no player", async (engagement) => {
  const { id } = await work({ engagement });
  await show(page(id));
  expect(await until(() => document.querySelector("h1") !== null)).toBe(true);
  await settle(50);
  expect(document.querySelector("[data-work-player]")).toBeNull();
});

describe("History: correcting Acquired, Started and Finished (ADR 0142)", () => {
  const shows = (label: string) => has(new RegExp(`^${label}, `), "button");

  it("Acquired is corrected through the Arcade: only the day moves; Added stays read-only", async () => {
    const { id } = await work({ acquisition: "OWNED", acquiredOn: "2026-11-20" });
    await show(page(id));
    expect(await until(() => shows("Acquired"))).toBe(true);
    expect(["Added"].filter(shows)).toEqual([]);
    await pickDay("Acquired", "2026-11-12");
    expect(await until(async () => (await getDocument<Work>(id))?.acquiredOn === "2026-11-12")).toBe(true);
    expect(await getDocument<Work>(id)).toMatchObject({ engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: "2026-11-01" });
  });

  it.each([
    ["UNSTARTED", "WANTED", {}, []],
    ["UNSTARTED", "OWNED", {}, ["Acquired"]],
    ["UNSTARTED", "BORROWED", {}, ["Acquired"]],
    ["UNSTARTED", "GONE", {}, ["Acquired"]],
    ["UNSTARTED", "WANTED", { acquiredOn: "2026-10-01" }, ["Acquired"]],
    ["IN_PROGRESS", "WANTED", {}, ["Started"]],
    ["DONE", "OWNED", {}, ["Acquired", "Started", "Finished"]],
  ] as const)("a work %s, %s %o shows %o", async (engagement, acquisition, days, expected) => {
    const { id } = await work({ engagement, acquisition, startedOn: "", ...days });
    await show(page(id));
    expect(await until(() => document.querySelector("h1") !== null)).toBe(true);
    await settle(50);
    expect(["Acquired", "Started", "Finished"].filter(shows)).toEqual(expected);
  });
});
