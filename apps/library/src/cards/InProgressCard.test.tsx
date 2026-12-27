// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { addDays, putDocument, todayStr } from "@lifeline/core";
import { anotherDay, click, control, has, offersAnotherDay, peekTests, showWithToasts, stored, until } from "@lifeline/parts/testing";
import { libraryApp } from "../index";
import { InProgressCard } from "./InProgressCard";

/** A Card that finishes a work (its "+1", then Mark done) offers Another day, as every finish outside the finish sheet does (#835). */
peekTests([libraryApp]);

it("Mark done after the last Part read from the Card offers Another day, which corrects the Finished day", async () => {
  const startedOn = addDays(todayStr(), -10);
  const { id } = await putDocument({
    type: "manga",
    title: "Akira",
    body: "",
    authors: [],
    engagement: "IN_PROGRESS",
    acquisition: "OWNED",
    slot: 0,
    addedOn: "2026-01-01",
    startedOn,
    liked: false,
    rating: 0,
    size: 3,
    partsTracked: true,
    caughtUpGroup: 0,
    caughtUpPart: 2,
  } as never);
  await showWithToasts(<InProgressCard settings={{}} configure={() => {}} />);
  expect(await until(() => has("Read Chapter 3", "button"))).toBe(true);
  await click(control("Read Chapter 3", "button"));
  expect(await until(() => has("Mark done", "button"))).toBe(true);
  await click(control("Mark done", "button"));
  expect(await until(async () => (await stored(id, "engagement")) === "DONE")).toBe(true);
  expect(await until(offersAnotherDay)).toBe(true);
  const day = addDays(todayStr(), -1);
  await anotherDay(day);
  expect(await until(async () => (await stored(id, "finishedOn")) === day)).toBe(true);
});
