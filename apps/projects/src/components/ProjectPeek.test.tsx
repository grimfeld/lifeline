// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { click, control, datePicker, fill, has, peekNew, peekTests, pickDay, press, stored } from "@lifeline/parts/testing";
import { projectsApp } from "../index";

/** The Projects App's Peek writes its own Fields through its operations (ADR 0085). */
peekTests([projectsApp]);

const project = (over: Record<string, unknown> = {}) => ({ type: "project", title: "Bathroom", outcome: "", stage: "done", start: null, deadline: null, startedOn: "2026-03-05", endedOn: "2026-03-09", emoji: "", color: "", rank: null, ...over });

it("a Project's outcome is edited in its Peek", async () => {
  const [id] = await peekNew(project({ stage: "active", startedOn: null, endedOn: null }));
  await fill("Outcome", "New tiles, no leak");
  await press("Outcome", "Enter");
  expect(await stored(id!, "outcome")).toBe("New tiles, no leak");
});

it("the days a finished Project started and ended are changed in its Peek", async () => {
  const [id] = await peekNew(project());
  await pickDay("Ended", "2026-03-07");
  await pickDay("Started", "2026-03-02");
  expect([await stored(id!, "startedOn"), await stored(id!, "endedOn"), await stored(id!, "stage")]).toEqual(["2026-03-02", "2026-03-07", "done"]);
});

it("an Ended day before the Started day is refused under its field, and the stored day stays", async () => {
  const [id] = await peekNew(project());
  await pickDay("Ended", "2026-03-04");
  expect(document.querySelector('[role="alert"]')?.textContent).toMatch(/^Ended can't be before Started/);
  expect(await stored(id!, "endedOn")).toBe("2026-03-09");
});

it("a Project done without a started day reads No date and takes one; neither day can be cleared", async () => {
  const [id] = await peekNew(project({ startedOn: null }));
  expect(has("Started, No date")).toBe(true);
  await pickDay("Started", "2026-03-02");
  expect(await stored(id!, "startedOn")).toBe("2026-03-02");
  await click(datePicker("Started"));
  expect(has("Clear", "button")).toBe(false);
});

it("shows Ended only once done or dropped, and neither day on a Project never started", async () => {
  await peekNew(project({ stage: "active", endedOn: null }));
  expect([has(/^Started, /), has(/^Ended, /)]).toEqual([true, false]);
  await peekNew(project({ stage: "planned", startedOn: null, endedOn: null }));
  expect([has(/^Started, /), has(/^Ended, /)]).toEqual([false, false]);
  expect(control(/^Planned start/, "button")).toBeTruthy();
});
