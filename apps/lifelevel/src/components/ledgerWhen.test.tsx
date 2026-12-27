// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { Navigate, Route, Routes } from "react-router";
import { putDocument } from "@lifeline/core";
import { has, peekTests, show, until } from "@lifeline/parts/testing";
import { lifelevelApp } from "../index";
import { HabitDetailScreen } from "../screens/HabitDetailScreen";
import { NegativeEditorDialog } from "./NegativeEditorDialog";
import type { Negative } from "../domain/types";

/** The places a logged row is read also correct when it happened (ADR 0142). */
peekTests([lifelevelApp]);

const occurredAt = new Date(2026, 7, 18, 9, 0).toISOString();

async function seed() {
  const habit = await putDocument({ type: "habit", title: "Read", difficulty: "normal" });
  const negative = await putDocument<Negative>({ type: "negative", title: "Scroll", gravity: "minor", affectsHabitId: habit.id });
  await putDocument({ type: "negative_completion", title: "Logged", negativeId: negative.id, affectedHabitId: habit.id, occurredAt, note: "" });
  return { habit, negative };
}

const whenButton = (ts: string) => `Change when, ${new Date(ts).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;
const later = new Date(2026, 7, 19, 9, 0).toISOString();
const whens = () => [...document.querySelectorAll('button[aria-label^="Change when, "]')].map((b) => b.getAttribute("aria-label"));

it("a Habit's page opens the moment of each row, Completions and hits alike", async () => {
  const { habit } = await seed();
  await putDocument({ type: "habit_completion", title: "Done", habitId: habit.id, occurredAt: later, note: "" });
  await show(
    <Routes>
      <Route path="/" element={<Navigate to={`/habit/${habit.id}`} replace />} />
      <Route path="/habit/:id" element={<HabitDetailScreen />} />
    </Routes>,
  );
  await until(() => has(/^Change when, /, "button"));
  expect(whens()).toEqual([whenButton(later), whenButton(occurredAt)]);
});

it("a Negative's dialog opens the moment of each logged row", async () => {
  const { negative } = await seed();
  await show(<NegativeEditorDialog open onOpenChange={() => {}} negative={negative} />);
  await until(() => has(/^Change when, /, "button"));
  expect(whens()).toEqual([whenButton(occurredAt)]);
});
