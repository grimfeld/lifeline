// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { documentsWhere, getDocument, putDocument, todayStr, type Document } from "@lifeline/core";
import { Stage, type Part } from "@lifeline/parts";
import { click, control, has, peekTests, settle, show } from "@lifeline/parts/testing";
import { discothequeApp } from "./index";
import { useDiscothequeStage } from "./stage";

/** The Discotheque hands its works in progress to Culture's stage (ADR 0140). */
peekTests([discothequeApp]);

function OnStage() {
  return <Stage works={useDiscothequeStage()} />;
}

const work = (type: string, title: string, fields: Record<string, unknown> = {}) =>
  putDocument({ type, title, body: "", creator: "", engagement: "IN_PROGRESS", startedOn: "2026-11-01", addedOn: "2026-01-01", ...fields });

async function drawn(name: string, role = "button") {
  for (let i = 0; i < 100 && !has(name, role); i++) await settle(10);
  return control(name, role);
}

it("an album's main button hears its next Track", async () => {
  const { id } = await work("music", "Blue", { partsTracked: true, size: 10, caughtUpPart: 3 });
  await show(<OnStage />);
  await click(await drawn("Hear Track 4"));
  const parts = await documentsWhere<Part>("discotheque_part", "work", id);
  expect(parts.map((p) => [p.number, p.readOn])).toEqual([[4, todayStr()]]);
});

type Stored = { engagement: string; startedOn: string; finishedOn: string; rating: number } & Document;

/** Wait until the work `id` as stored passes `ok`. */
async function storedWhen(id: string, ok: (w: Stored) => boolean) {
  for (let i = 0; i < 50 && !ok((await getDocument<Stored>(id))!); i++) await settle(10);
  return (await getDocument<Stored>(id))!;
}

it("finishing from the stage opens the finish sheet; its stars are kept, and Not done yet puts it back in progress with its started day", async () => {
  const { id } = await work("music", "Blue");
  await show(<OnStage />);
  await click(await drawn("Finish"));
  await storedWhen(id, (w) => w.engagement === "DONE");
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Listened today");
  await click(control("3 stars", "radio"));
  expect((await storedWhen(id, (w) => w.rating === 3)).rating).toBe(3);
  await click(control("Not done yet", "button"));
  const back = await storedWhen(id, (w) => w.engagement === "IN_PROGRESS");
  expect([back.engagement, back.startedOn, back.finishedOn, back.rating]).toEqual(["IN_PROGRESS", "2026-11-01", "", 3]);
});

it("Not done yet keeps a work with no started day in progress", async () => {
  const { id } = await work("music", "Blue", { startedOn: "" });
  await show(<OnStage />);
  await click(await drawn("Finish"));
  await storedWhen(id, (w) => w.engagement === "DONE");
  await click(control("Not done yet", "button"));
  const back = await storedWhen(id, (w) => w.engagement !== "DONE");
  expect([back.engagement, back.finishedOn]).toEqual(["IN_PROGRESS", ""]);
});

it("the ⋯ menu tracks an untracked album's Tracks", async () => {
  const { id } = await work("music", "Blue", { size: 10 });
  await show(<OnStage />);
  await click(await drawn("More actions"));
  await click(await drawn("Track tracks", "menuitem"));
  await drawn("Hear Track 1");
  expect((await getDocument<{ partsTracked: boolean } & Document>(id))?.partsTracked).toBe(true);
});
