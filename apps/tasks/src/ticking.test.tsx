// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { addDays, todayStr, useDocument } from "@lifeline/core";
import { anotherDay, click, control, has, offersAnotherDay, peekTests, settle, showWithToasts, until } from "@lifeline/parts/testing";
import { tasksApp } from "./index";
import { taskCommands } from "./commands";
import { addTask, allTasks } from "./data/repo";
import { TodayTasksCard } from "./cards/TodayTasksCard";
import { UnassignedCard } from "./cards/UnassignedCard";
import { TaskPeek } from "./components/TaskPeek";

/** Ticking a Task in its own App offers Another day in the toast (ADR 0142); the Peek's Done doesn't. */
peekTests([tasksApp]);

const TITLE = "Post the letter";
const completedOn = async () => (await allTasks()).find((t) => t.title === TITLE)?.completedOn ?? null;
const CompleteDialog = taskCommands.find((c) => c.id === "tasks.complete")!.dialog!;

async function tickAndMoveToYesterday(tick: () => HTMLElement) {
  await click(tick());
  expect(await until(offersAnotherDay)).toBe(true);
  const yesterday = addDays(todayStr(), -1);
  await anotherDay(yesterday);
  expect(await until(async () => (await completedOn()) === yesterday)).toBe(true);
}

describe("a tick offers Another day", () => {
  it("on the Tasks today Card, whose tick is named for the Task", async () => {
    await addTask({ title: TITLE, date: todayStr() });
    await showWithToasts(<TodayTasksCard />);
    await until(() => has(`Mark ${TITLE} done`, "button"));
    await tickAndMoveToYesterday(() => control(`Mark ${TITLE} done`, "button"));
    expect(await until(() => has(`Mark ${TITLE} not done`, "button"))).toBe(true);
  });

  it("on the Unassigned Card", async () => {
    await addTask({ title: TITLE });
    await showWithToasts(<UnassignedCard />);
    await until(() => !!document.querySelector('button[title="Done"]'));
    await tickAndMoveToYesterday(() => document.querySelector<HTMLElement>('button[title="Done"]')!);
  });

  it("in the palette's Complete a task", async () => {
    await addTask({ title: TITLE, date: todayStr() });
    await showWithToasts(<CompleteDialog open onOpenChange={() => {}} />);
    await until(() => has(TITLE, "button"));
    await tickAndMoveToYesterday(() => control(TITLE, "button"));
  });
});

/** The Task Peek, live as the Peek frame draws it. */
function LivePeek({ id }: { id: string }) {
  const doc = useDocument(id);
  return doc ? <TaskPeek doc={doc} /> : null;
}

describe("the Task Peek's Done", () => {
  it("shows its day in place, and no toast", async () => {
    const id = await addTask({ title: TITLE });
    await showWithToasts(<LivePeek id={id} />);
    await until(() => has("Done", "button"));
    await click(control("Done", "button"));
    expect(await until(async () => (await completedOn()) === todayStr())).toBe(true);
    expect(await until(() => has("Not done", "button"))).toBe(true);
    await settle(100);
    expect(offersAnotherDay()).toBe(false);
    expect(document.querySelector("[data-sonner-toast]")).toBeNull();
  });
});
