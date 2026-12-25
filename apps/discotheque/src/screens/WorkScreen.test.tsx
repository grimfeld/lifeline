// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { Route, Routes } from "react-router";
import { patchDocument, putDocument } from "@lifeline/core";
import { has, peekTests, settle, show } from "@lifeline/parts/testing";
import { discothequeApp } from "../index";
import { WorkScreen } from "./WorkScreen";

/** A Work page shows the work's Player in place of the cover while it is in progress, and the plain cover otherwise (ADR 0140). */
peekTests([discothequeApp]);

const work = (fields: Record<string, unknown> = {}) =>
  putDocument({
    type: "music",
    title: "A work",
    body: "",
    creator: "",
    engagement: "IN_PROGRESS",
    acquisition: "OWNED",
    startedOn: "2026-11-01",
    addedOn: "2026-01-01",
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

const player = () =>
  document.querySelector('[data-work-player] [data-player="deck"]');

it("a work in progress shows its player with the main button, until it is finished", async () => {
  const { id } = await work();
  await show(page(id));
  expect(await until(() => !!player())).toBe(true);
  expect(has("Finish", "button")).toBe(true);
  await patchDocument(id, { engagement: "DONE" });
  expect(await until(() => !player())).toBe(true);
  expect(document.querySelector("[data-work-player]")).toBeNull();
});

it.each(["UNSTARTED", "DONE", "ABANDONED"])(
  "a work %s shows its plain cover, no player",
  async (engagement) => {
    const { id } = await work({ engagement });
    await show(page(id));
    expect(await until(() => document.querySelector("h1") !== null)).toBe(true);
    await settle(50);
    expect(document.querySelector("[data-work-player]")).toBeNull();
  },
);
