// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { documentsWhere, getDocument, putDocument, todayStr, type Document } from "@lifeline/core";
import { Stage, type Part } from "@lifeline/parts";
import { click, control, has, peekTests, settle, show } from "@lifeline/parts/testing";
import { libraryApp } from "./index";
import { useLibraryStage, useLibraryWaiting } from "./stage";

/** The Library hands its works in progress to Culture's stage (ADR 0140); the stage reads the next Part as "+1" does. */
peekTests([libraryApp]);

function LibraryOnStage() {
  return <Stage works={useLibraryStage()} />;
}

const work = (title: string, fields: Record<string, unknown>) =>
  putDocument({ type: "manga", title, body: "", authors: [], engagement: "IN_PROGRESS", acquisition: "OWNED", slot: 0, addedOn: "2026-01-01", ...fields });

/** Wait for the control named `name` to be drawn (the store answers after the first draw). */
async function drawn(name: string | RegExp, role = "button") {
  for (let i = 0; i < 100 && !has(name, role); i++) await settle(10);
  return control(name, role);
}

it("the main button reads the next Part, and the stage moves on to the one after", async () => {
  const { id } = await work("Vinland Saga", { startedOn: "2026-11-01", partsTracked: true, size: 18, caughtUpPart: 11 });
  await show(<LibraryOnStage />);
  const main = await drawn("Read Chapter 12");
  expect(document.body.textContent).toContain("11 of 18 chapters");
  await click(main);
  const parts = await documentsWhere<Part>("library_part", "work", id);
  expect(parts.map((p) => [p.number, p.readOn])).toEqual([[12, todayStr()]]);
  await drawn("Read Chapter 13");
  expect(document.body.textContent).toContain("12 of 18 chapters");
});

it("a work whose Parts aren't tracked finishes from its main button", async () => {
  const { id } = await work("Blame!", { startedOn: "2026-11-01", partsTracked: false, size: 10 });
  await show(<LibraryOnStage />);
  await click(await drawn("Finish"));
  for (let i = 0; i < 50 && (await getDocument<{ engagement: string } & Document>(id))?.engagement !== "DONE"; i++) await settle(10);
  expect((await getDocument<{ engagement: string } & Document>(id))?.engagement).toBe("DONE");
});

it("the strip lists every work in progress, latest started first, and puts the chosen one on the stage", async () => {
  await work("Older", { startedOn: "2026-10-01" });
  await work("Newer", { startedOn: "2026-12-01" });
  await show(<LibraryOnStage />);
  const newer = await drawn("Newer, reading");
  const older = control("Older, reading", "button");
  expect(newer.getAttribute("aria-pressed")).toBe("true");
  expect(older.getAttribute("aria-pressed")).toBe("false");
  expect(document.querySelector("h2")?.textContent).toBe("Newer");
  await click(older);
  expect(older.getAttribute("aria-pressed")).toBe("true");
  expect(document.querySelector("h2")?.textContent).toBe("Older");
});

function LibraryEmptyStage() {
  return <Stage works={[]} waiting={useLibraryWaiting()} />;
}

it("with nothing in progress, the empty stage offers the Nightstand first, then the oldest waiting, and starts the one chosen", async () => {
  await work("Oldest", { engagement: "UNSTARTED", addedOn: "2020-01-01" });
  const { id } = await work("Slotted", { type: "book", engagement: "UNSTARTED", addedOn: "2026-06-01", slot: 1, slottedOn: "2026-06-02" });
  await work("Newest", { engagement: "UNSTARTED", addedOn: "2026-12-01" });
  await work("Later", { engagement: "UNSTARTED", addedOn: "2026-12-20" });
  await work("Read", { engagement: "DONE", addedOn: "2019-01-01" });
  await show(<LibraryEmptyStage />);
  await drawn("Start Slotted");
  expect([...document.querySelectorAll('[aria-label^="Start "]')].map((b) => b.getAttribute("aria-label"))).toEqual(["Start Slotted", "Start Oldest", "Start Newest"]);
  await click(control("Start Slotted", "button"));
  for (let i = 0; i < 50 && (await getDocument<{ engagement: string } & Document>(id))?.engagement !== "IN_PROGRESS"; i++) await settle(10);
  expect((await getDocument<{ engagement: string; startedOn: string } & Document>(id))?.startedOn).toBe(todayStr());
});
