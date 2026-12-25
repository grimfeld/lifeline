// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { documentsWhere, getDocument, putDocument, todayStr, type Document } from "@lifeline/core";
import { Stage, type Part } from "@lifeline/parts";
import { click, control, has, peekTests, settle, show } from "@lifeline/parts/testing";
import { cinemaApp } from "./index";
import { useCinemaStage, useCinemaWaiting } from "./stage";

/** The Cinema hands its works in progress to Culture's stage (ADR 0140). */
peekTests([cinemaApp]);

function OnStage() {
  return <Stage works={useCinemaStage()} />;
}

const work = (type: string, title: string, fields: Record<string, unknown> = {}) =>
  putDocument({ type, title, body: "", creator: "", engagement: "IN_PROGRESS", startedOn: "2026-11-01", addedOn: "2026-01-01", ...fields });

async function drawn(name: string, role = "button") {
  for (let i = 0; i < 100 && !has(name, role); i++) await settle(10);
  return control(name, role);
}

it("a series' main button watches its next Episode", async () => {
  const { id } = await work("series", "Severance", { partsTracked: true, caughtUpGroup: 2, caughtUpPart: 2 });
  await show(<OnStage />);
  await click(await drawn("Watch S2E3"));
  const parts = await documentsWhere<Part>("cinema_part", "work", id);
  expect(parts.map((p) => [p.group, p.number, p.readOn])).toEqual([[2, 3, todayStr()]]);
});

it("a film's main button finishes it", async () => {
  const { id } = await work("movie", "Heat");
  await show(<OnStage />);
  await click(await drawn("Finish"));
  for (let i = 0; i < 50 && (await getDocument<{ engagement: string } & Document>(id))?.engagement !== "DONE"; i++) await settle(10);
  expect((await getDocument<{ engagement: string } & Document>(id))?.engagement).toBe("DONE");
});

function EmptyStage() {
  return <Stage works={[]} waiting={useCinemaWaiting()} />;
}

it("with nothing in progress, the empty stage offers what is waiting to watch, and starts it", async () => {
  const { id } = await work("movie", "Aftersun", { engagement: "UNSTARTED", startedOn: "" });
  await work("movie", "Seen", { engagement: "DONE" });
  await show(<EmptyStage />);
  await click(await drawn("Start Aftersun"));
  expect(has("Start Seen", "button")).toBe(false);
  for (let i = 0; i < 50 && (await getDocument<{ engagement: string } & Document>(id))?.engagement !== "IN_PROGRESS"; i++) await settle(10);
  expect((await getDocument<{ engagement: string } & Document>(id))?.engagement).toBe("IN_PROGRESS");
});

type Stored = { engagement: string; startedOn: string; finishedOn: string; rating: number } & Document;

/** Wait until the work `id` as stored passes `ok`. */
async function storedWhen(id: string, ok: (w: Stored) => boolean) {
  for (let i = 0; i < 50 && !ok((await getDocument<Stored>(id))!); i++) await settle(10);
  return (await getDocument<Stored>(id))!;
}

it("finishing from the stage opens the finish sheet; its stars are kept, and Not done yet puts it back in progress with its started day", async () => {
  const { id } = await work("movie", "Heat");
  await show(<OnStage />);
  await click(await drawn("Finish"));
  await storedWhen(id, (w) => w.engagement === "DONE");
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Watched today");
  await click(control("3 stars", "radio"));
  expect((await storedWhen(id, (w) => w.rating === 3)).rating).toBe(3);
  await click(control("Not done yet", "button"));
  const back = await storedWhen(id, (w) => w.engagement === "IN_PROGRESS");
  expect([back.engagement, back.startedOn, back.finishedOn, back.rating]).toEqual(["IN_PROGRESS", "2026-11-01", "", 3]);
});

it("Not done yet keeps a work with no started day in progress", async () => {
  const { id } = await work("movie", "Heat", { startedOn: "" });
  await show(<OnStage />);
  await click(await drawn("Finish"));
  await storedWhen(id, (w) => w.engagement === "DONE");
  await click(control("Not done yet", "button"));
  const back = await storedWhen(id, (w) => w.engagement !== "DONE");
  expect([back.engagement, back.finishedOn]).toEqual(["IN_PROGRESS", ""]);
});

it("the ⋯ menu tracks an untracked series' Episodes", async () => {
  const { id } = await work("series", "Severance");
  await show(<OnStage />);
  await click(await drawn("More actions"));
  await click(await drawn("Track episodes", "menuitem"));
  await drawn("Watch Episode 1");
  expect((await getDocument<{ partsTracked: boolean } & Document>(id))?.partsTracked).toBe(true);
});

it("a film's ⋯ menu offers no Parts to track", async () => {
  await work("movie", "Heat");
  await show(<OnStage />);
  await click(await drawn("More actions"));
  await drawn("Delete", "menuitem");
  expect(has(/^Track /, "menuitem")).toBe(false);
});
