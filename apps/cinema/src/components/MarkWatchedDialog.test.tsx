// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { addDays, getDocument, putDocument, todayStr, type Document } from "@lifeline/core";
import { click, control, has, peekTests, pickDay, pickerShows, settle, show, until } from "@lifeline/parts/testing";
import { cinemaApp } from "../index";
import { MarkWatchedDialog } from "./MarkWatchedDialog";

/** "Mark watched…": its stars step shows the day the work was finished on, and moves it through the Cinema's operation (ADR 0142). */
peekTests([cinemaApp]);

type Stored = { engagement: string; finishedOn: string } & Document;

async function storedWhen(id: string, ok: (w: Stored) => boolean) {
  for (let i = 0; i < 50 && !ok((await getDocument<Stored>(id))!); i++) await settle(10);
  return (await getDocument<Stored>(id))!;
}

async function markWatched(title: string, startedOn: string) {
  const { id } = await putDocument({ type: "movie", title, body: "", creator: "", engagement: "IN_PROGRESS", startedOn, addedOn: "2026-01-01" });
  await show(<MarkWatchedDialog open onOpenChange={() => {}} />);
  const row = new RegExp(title);
  for (let i = 0; i < 100 && !has(row, "button"); i++) await settle(10);
  await click(control(row, "button"));
  await storedWhen(id, (w) => w.engagement === "DONE");
  return id;
}

it("the stars step shows the day it was watched, and a day picked there moves the finish to it", async () => {
  const id = await markWatched("Heat", "2026-01-02");
  expect(await until(() => pickerShows("Watched", todayStr()))).toBe(true);
  await pickDay("Watched", addDays(todayStr(), -1));
  expect((await storedWhen(id, (w) => w.finishedOn !== todayStr())).finishedOn).toBe(addDays(todayStr(), -1));
});

it("a day before the work's Started day is refused under the day, and the finish stays", async () => {
  const id = await markWatched("Ronin", todayStr());
  await pickDay("Watched", addDays(todayStr(), -1));
  expect(document.querySelector('[role="alert"]')?.textContent).toMatch(/^Finished can't be before Started/);
  expect((await getDocument<Stored>(id))!.finishedOn).toBe(todayStr());
});
