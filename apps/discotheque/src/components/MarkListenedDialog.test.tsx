// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { addDays, getDocument, putDocument, todayStr, type Document } from "@lifeline/core";
import { click, control, datePicker, has, peekTests, pickDay, settle, show } from "@lifeline/parts/testing";
import { discothequeApp } from "../index";
import { MarkListenedDialog } from "./MarkListenedDialog";

/** "Mark listened…": its stars step shows the day the work was finished on, and moves it through the Discotheque's operation (ADR 0142). */
peekTests([discothequeApp]);

type Stored = { engagement: string; finishedOn: string } & Document;

async function storedWhen(id: string, ok: (w: Stored) => boolean) {
  for (let i = 0; i < 50 && !ok((await getDocument<Stored>(id))!); i++) await settle(10);
  return (await getDocument<Stored>(id))!;
}

async function markListened(title: string, startedOn: string) {
  const { id } = await putDocument({ type: "music", title, body: "", creator: "", engagement: "IN_PROGRESS", startedOn, addedOn: "2026-01-01" });
  await show(<MarkListenedDialog open onOpenChange={() => {}} />);
  const row = new RegExp(title);
  for (let i = 0; i < 100 && !has(row, "button"); i++) await settle(10);
  await click(control(row, "button"));
  await storedWhen(id, (w) => w.engagement === "DONE");
  for (let i = 0; i < 100 && datePicker("Listened").getAttribute("aria-label")!.includes("No date"); i++) await settle(10);
  return id;
}

it("the stars step shows the day it was heard, and a day picked there moves the finish to it", async () => {
  const id = await markListened("Blue", "2026-01-02");
  expect(datePicker("Listened").getAttribute("aria-label")).not.toContain("No date");
  await pickDay("Listened", addDays(todayStr(), -1));
  expect((await storedWhen(id, (w) => w.finishedOn !== todayStr())).finishedOn).toBe(addDays(todayStr(), -1));
});

it("a day before the work's Started day is refused under the day, and the finish stays", async () => {
  const id = await markListened("Hejira", todayStr());
  await pickDay("Listened", addDays(todayStr(), -1));
  expect(document.querySelector('[role="alert"]')?.textContent).toMatch(/^Finished can't be before Started/);
  expect((await getDocument<Stored>(id))!.finishedOn).toBe(todayStr());
});
