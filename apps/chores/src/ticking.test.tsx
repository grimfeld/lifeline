// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { addDays, documentsOf, todayStr } from "@lifeline/core";
import { anotherDay, click, control, has, offersAnotherDay, peekTests, showWithToasts, until } from "@lifeline/parts/testing";
import { choresApp } from "./index";
import { choreCommands } from "./commands";
import { addChore } from "./data/repo";
import { ChoresScreen } from "./screens/ChoresScreen";
import { DueTodayCard } from "./cards/DueTodayCard";
import type { Completion } from "./domain/types";

/** Ticking a Chore in its own App offers Another day in the toast (ADR 0142). */
peekTests([choresApp]);

const ticks = async () => (await documentsOf<Completion>("chore_completion")).map((c) => c.doneOn).sort();
const dueChore = () => addChore({ title: "Water the plants", tags: [], schedule: { kind: "interval", days: 7 }, anchorDate: todayStr() });
const CompleteDialog = choreCommands.find((c) => c.id === "chores.complete")!.dialog!;

async function tickAndMoveToYesterday(tick: () => HTMLElement) {
  await click(tick());
  expect(await until(offersAnotherDay)).toBe(true);
  const yesterday = addDays(todayStr(), -1);
  await anotherDay(yesterday);
  expect(await until(async () => (await ticks()).join() === yesterday)).toBe(true);
}

describe("a tick offers Another day", () => {
  it("on the Chores page", async () => {
    await dueChore();
    await showWithToasts(<ChoresScreen />);
    await until(() => has("Mark Water the plants done", "button"));
    await tickAndMoveToYesterday(() => control("Mark Water the plants done", "button"));
  });

  it("on the Chores due today Card", async () => {
    await dueChore();
    await showWithToasts(<DueTodayCard />);
    await until(() => has("Mark Water the plants done", "button"));
    await tickAndMoveToYesterday(() => control("Mark Water the plants done", "button"));
  });

  it("in the palette's Complete a chore", async () => {
    await dueChore();
    await showWithToasts(<CompleteDialog open onOpenChange={() => {}} />);
    await until(() => has("Water the plants", "button"));
    await tickAndMoveToYesterday(() => control("Water the plants", "button"));
  });
});
