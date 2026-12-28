// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route, Routes } from "react-router";
import { documentsOf } from "@lifeline/core";
import { click, control, fill, has, leave, peekTests, pickDay, show, until } from "@lifeline/parts/testing";
import { addEntry, addStat } from "../data/repo";
import { statsApp } from "../index";
import { STAT_ENTRY, type Entry, type StatKind } from "../domain/types";
import { StatDetailScreen } from "./StatDetailScreen";

/** A Stat's page: when an Entry happened is corrected from its row (ADR 0142). */
peekTests([statsApp]);

// Wed 16 Sep 2026, 15:00 local.
beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 8, 16, 15) }));
afterEach(() => void vi.useRealTimers());

const at = (day: number, hour: number, minute = 0) => new Date(2026, 8, day, hour, minute).toISOString();
const stored = async () => (await documentsOf<Entry>(STAT_ENTRY))[0]!.ts;
const shown = (ts: string, time: boolean) => (time ? new Date(ts).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : new Date(ts).toLocaleDateString());
const whenButton = (ts: string, time = true) => `Change when, ${shown(ts, time)}`;
const alert = () => document.querySelector('[role="alert"]')?.textContent;

async function page(kind: StatKind, ts: string) {
  const id = await addStat({ title: "Run", kind, unit: "km", color: "blue", defaultIncrement: 0, quota: 0, universeSize: 0, items: [], tags: [] });
  await addEntry({ statId: id, value: 5, ts });
  await show(
    <Routes location={`/x/${id}`}>
      <Route path="/x/:id" element={<StatDetailScreen />} />
    </Routes>,
  );
  await until(() => has(/^Change when, /));
}

describe("an Entry's date and time", () => {
  it("is changed to another day and time, and the row shows it", async () => {
    await page("additive", at(15, 8));
    await click(control(whenButton(at(15, 8))));
    await pickDay("When", "2026-09-10");
    await fill("Time", "18:30");
    await leave("Time");
    expect(await stored()).toBe(at(15, 8));
    await click(control("Save", "button"));
    expect(await until(() => has(whenButton(at(10, 18, 30))))).toBe(true);
    expect(await stored()).toBe(at(10, 18, 30));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("shows a refusal under the field for a time later than now, keeping the stored one", async () => {
    await page("measurement", at(16, 8));
    await click(control(whenButton(at(16, 8))));
    await fill("Time", "16:00");
    await leave("Time");
    await click(control("Save", "button"));
    expect(await until(() => alert() === "A time still to come can't be picked.")).toBe(true);
    expect(await stored()).toBe(at(16, 8));
    // Gone once the field holds something else.
    await fill("Time", "09:00");
    await leave("Time");
    expect(alert()).toBeUndefined();
  });

  it("is a day alone for a yes/no Stat, kept at noon, days after today not offered", async () => {
    await page("boolean", at(15, 12));
    await click(control(whenButton(at(15, 12), false)));
    expect(has("Time")).toBe(false);
    await click(control(/^Day, /, "button"));
    const day = (d: string) => document.querySelector<HTMLButtonElement>(`[role="gridcell"][data-day="${d}"] button`)!;
    expect(day("2026-09-17").disabled).toBe(true);
    await click(day("2026-09-14"));
    await click(control("Save", "button"));
    expect(await until(() => has(whenButton(at(14, 12), false)))).toBe(true);
    expect(await stored()).toBe(at(14, 12));
  });
});
