// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Entry, Stat } from "../domain/types";
import { StatCard } from "./StatCard";

/** The Stats page's tile: with a Daily quota it reads today, its Streak and the days met (ADR 0139). */
let root: Root;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 7, 16, 15) });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
});

const stat = (quota: number) => ({ id: "s1", title: "Push-ups", kind: "additive", unit: "push-ups", color: "blue", defaultIncrement: 10, quota, universeSize: 0, items: [], tags: [] }) as unknown as Stat;
const e = (day: number, value: number) => ({ id: `${day}-${value}`, statId: "s1", value, item: "", ts: new Date(2026, 7, day, 12).toISOString() }) as Entry;
const show = (s: Stat, entries: Entry[]) => act(() => root.render(<StatCard stat={s} entries={entries} onOpen={() => {}} />));
const text = () => document.body.textContent!.replace(/\s+/g, " ");
const filledDays = () => [...document.querySelectorAll<HTMLElement>('[title^="2026-"]')].filter((c) => c.style.background).map((c) => c.title);

it("headlines today against the quota, with the Streak and the last 14 days met", () => {
  show(stat(100), [e(14, 100), e(15, 120), e(16, 40)]);
  expect(text()).toContain("40 / 100push-upstoday");
  expect(text()).not.toContain("this year");
  expect(text()).not.toContain("Daily quota met");
  expect(document.querySelector('[title="Current streak"]')!.textContent!.trim()).toBe("2");
  expect(document.querySelector('[role="img"][aria-label="Current streak: 2 days"]')).not.toBeNull();
  expect(document.querySelectorAll('[title^="2026-"]')).toHaveLength(14);
  expect(filledDays()).toEqual(["2026-08-14", "2026-08-15"]);
  expect(document.querySelector('[aria-label="Daily quota met on 2 of the last 14 days"]')).not.toBeNull();
});

it("says today is met in words as well as colour, over the quota too", () => {
  show(stat(100), [e(16, 130)]);
  expect(text()).toContain("130 / 100");
  expect(text()).toContain("Daily quota met");
});

it("keeps the year's total and no strip without a quota", () => {
  show(stat(0), [e(15, 120), e(16, 40)]);
  expect(text()).toContain("160push-upsthis year");
  expect(filledDays()).toEqual([]);
  expect(document.querySelector('[title="Current streak"]')).toBeNull();
});

it("opens the Stat from the keyboard, by its name", () => {
  const onOpen = vi.fn();
  act(() => root.render(<StatCard stat={stat(100)} entries={[]} onOpen={onOpen} />));
  const name = [...document.querySelectorAll("button")].find((b) => b.textContent === "Push-ups");
  expect(name).toBeDefined();
  act(() => name!.focus());
  expect(document.activeElement).toBe(name);
  // jsdom doesn't turn Enter into the click a browser gives a focused button: do as it does.
  act(() => {
    if (name!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))) name!.click();
  });
  expect(onOpen).toHaveBeenCalledTimes(1);
});
