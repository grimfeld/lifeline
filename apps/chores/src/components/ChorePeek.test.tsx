// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it, vi, afterEach } from "vitest";
import { addDays, documentsOf, getDocument, todayStr, useDocument, formatHuman } from "@lifeline/core";
import { anotherDay, click, control, has, offersAnotherDay, pickDay, peekTests, settle, showWithToasts, until } from "@lifeline/parts/testing";
import { choresApp } from "../index";
import { addChore, completeChore } from "../data/repo";
import type { Chore, Completion } from "../domain/types";
import { ChorePeek } from "./ChorePeek";

/** The Chore's Peek corrects the days it was done (ADR 0142). */
peekTests([choresApp]);
afterEach(() => vi.useRealTimers());

function LivePeek({ id }: { id: string }) {
  const doc = useDocument(id);
  return doc ? <ChorePeek doc={doc} /> : null;
}

const ticks = async () => (await documentsOf<Completion>("chore_completion")).map((c) => c.doneOn).sort();
const removes = () => [...document.querySelectorAll<HTMLElement>("button[aria-label^='Remove the tick of ']")];
const dayPickers = () => [...document.querySelectorAll<HTMLElement>('[data-slot="date-picker"]')];

async function chore(...days: string[]) {
  const id = await addChore({ title: "Water the plants", tags: [], schedule: { kind: "interval", days: 7 }, anchorDate: todayStr() });
  for (const d of days) await completeChore(id, d);
  await showWithToasts(<LivePeek id={id} />);
  await until(() => has(/Mark done|Done today/, "button"));
  return id;
}

/** Mid-month, so yesterday and tomorrow are in the month the calendar opens on. Only the clock's reading is faked. */
function midMonth() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 2, 15, 12));
}

describe("Mark done in the Peek", () => {
  it("offers Another day, which moves today's tick and the Chore's next due day with it", async () => {
    const id = await chore();
    await click(control(/Mark done/, "button"));
    expect(await until(offersAnotherDay)).toBe(true);
    const yesterday = addDays(todayStr(), -1);
    await anotherDay(yesterday);
    expect(await until(async () => (await ticks()).join() === yesterday)).toBe(true);
    expect((await getDocument<Chore>(id))!.anchorDate).toBe(yesterday);
  });

  it("Another day onto a day already ticked is refused, naming it, and today's tick stays", async () => {
    midMonth();
    const yesterday = addDays(todayStr(), -1);
    await chore(yesterday);
    await click(control(/Mark done/, "button"));
    await anotherDay(yesterday);
    expect(await until(() => document.body.textContent!.includes(`Already done on ${formatHuman(yesterday)}`))).toBe(true);
    expect(await ticks()).toEqual([yesterday, todayStr()]);
  });
});

describe("the days it was done", () => {
  it("are listed newest first, 10 at a time with Show more", async () => {
    const days = Array.from({ length: 12 }, (_, i) => addDays(todayStr(), -i));
    await chore(...days);
    expect(await until(() => removes().length === 10)).toBe(true);
    expect(removes()[0]!.getAttribute("aria-label")).toBe(`Remove the tick of ${formatHuman(days[0]!)}`);
    expect(removes()[9]!.getAttribute("aria-label")).toBe(`Remove the tick of ${formatHuman(days[9]!)}`);
    await click(control(/Show more/, "button"));
    expect(removes().length).toBe(12);
    expect(has(/Show more/, "button")).toBe(false);
  });

  it("are not listed for a Chore never done", async () => {
    await chore();
    await settle(50);
    expect(dayPickers().length).toBe(0);
  });

  it("each can be moved to another day", async () => {
    midMonth();
    const yesterday = addDays(todayStr(), -1);
    await chore(todayStr());
    await until(() => dayPickers().length === 1);
    await pickDay("Done", yesterday);
    expect(await until(async () => (await ticks()).join() === yesterday)).toBe(true);
  });

  it("a move onto a day already ticked is refused under the day, naming it, and nothing changes", async () => {
    midMonth();
    const today = todayStr();
    const yesterday = addDays(today, -1);
    await chore(today, yesterday);
    await until(() => dayPickers().length === 2);
    await click(dayPickers()[0]!);
    await click(document.querySelector<HTMLElement>(`[role="gridcell"][data-day="${yesterday}"] button`)!);
    expect(await until(() => document.querySelector('[role="alert"]')?.textContent === `Already done on ${formatHuman(yesterday)}.`)).toBe(true);
    expect(await ticks()).toEqual([yesterday, today]);
  });

  it("offer no day after today", async () => {
    midMonth();
    await chore(todayStr());
    await until(() => dayPickers().length === 1);
    await click(dayPickers()[0]!);
    const tomorrow = document.querySelector<HTMLButtonElement>(`[role="gridcell"][data-day="${addDays(todayStr(), 1)}"] button`);
    expect(tomorrow).not.toBeNull();
    expect(tomorrow!.disabled).toBe(true);
  });

  it("each tick can be removed, and Undo in its toast puts it back", async () => {
    const yesterday = addDays(todayStr(), -1);
    await chore(yesterday);
    await until(() => removes().length === 1);
    await click(removes()[0]!);
    expect(await until(async () => (await ticks()).length === 0)).toBe(true);
    expect(await until(() => has("Undo", "button"))).toBe(true);
    await click(control("Undo", "button"));
    expect(await until(async () => (await ticks()).join() === yesterday)).toBe(true);
  });

  it("a removed tick hands focus to the next row's remove, else the previous one's, else Mark done", async () => {
    const [a, b, c] = [-1, -2, -3].map((n) => addDays(todayStr(), n));
    await chore(a!, b!, c!);
    await until(() => removes().length === 3);
    const removeOf = (day: string) => control(`Remove the tick of ${formatHuman(day)}`, "button");
    await click(removeOf(b!));
    expect(await until(() => document.activeElement === removeOf(c!))).toBe(true);
    await click(removeOf(c!));
    expect(await until(() => document.activeElement === removeOf(a!))).toBe(true);
    await click(removeOf(a!));
    expect(await until(() => document.activeElement === control("Mark done", "button"))).toBe(true);
  });
});
