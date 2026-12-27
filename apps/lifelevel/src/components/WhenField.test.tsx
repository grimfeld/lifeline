// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getDocument, putDocument, useDocument } from "@lifeline/core";
import { click, control, fill, has, leave, peekTests, settle, show, until } from "@lifeline/parts/testing";
import { lifelevelApp } from "../index";
import type { HabitCompletion } from "../domain/types";
import { WhenField } from "./WhenField";

peekTests([lifelevelApp]);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 7, 20, 15, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

function Live({ id }: { id: string }) {
  const row = useDocument(id) as HabitCompletion | undefined;
  return row ? <WhenField id={id} occurredAt={row.occurredAt} /> : null;
}

async function logged(occurredAt: string) {
  const habit = await putDocument({ type: "habit", title: "Read", difficulty: "normal" });
  const row = await putDocument<HabitCompletion>({ type: "habit_completion", title: "Done", habitId: habit.id, occurredAt, note: "" });
  await show(<Live id={row.id} />);
  await until(() => has(/^When, /, "button"));
  return row.id;
}

const occurredAt = async (id: string) => (await getDocument<HabitCompletion>(id))?.occurredAt;

it("tapping the date and time opens them, and a new time is saved", async () => {
  const id = await logged(new Date(2026, 7, 18, 9, 0).toISOString());
  await click(control("When, Aug 18, 2026, 9:00 AM", "button"));
  await fill("Time", "1030");
  await leave("Time");
  expect(await until(async () => (await occurredAt(id)) === new Date(2026, 7, 18, 10, 30).toISOString())).toBe(true);
});

it("a time later than now is refused under the field, and the stored one stays", async () => {
  const stored = new Date(2026, 7, 20, 9, 0).toISOString();
  const id = await logged(stored);
  await click(control(/^When, /, "button"));
  await fill("Time", "2300");
  await leave("Time");
  await until(() => !!document.querySelector('[role="alert"]'));
  expect(document.querySelector('[role="alert"]')?.textContent).toBe("A time still to come can't be picked.");
  await settle();
  expect(await occurredAt(id)).toBe(stored);
  expect((control("Time") as HTMLInputElement).value).toBe("9:00 AM");
});
