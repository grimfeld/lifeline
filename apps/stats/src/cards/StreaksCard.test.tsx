// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CardProps } from "@lifeline/core";
import { StreaksCard } from "./StreaksCard";

// The same arrays on every render, as a live query gives while nothing is written.
const store = vi.hoisted(() => {
  const e = (day: number) => ({ id: `${day}`, statId: "s1", value: 1, item: "", ts: new Date(2026, 7, day, 12).toISOString() });
  return { stats: [{ id: "s1", title: "Stretching", kind: "boolean", color: "blue", quota: 0, items: [], tags: [] }], entries: [e(15), e(16)] };
});
vi.mock("../data/repo", async (original) => ({ ...(await original<object>()), useStats: () => store.stats, useEntries: () => store.entries }));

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

const current = () => document.querySelector('[title="Current streak"]')!.textContent!.trim();

it("ranks by the new day's Streaks once the app is looked at again", () => {
  act(() => root.render(<StreaksCard {...({ settings: {} } as CardProps)} />));
  expect(current()).toBe("2");
  vi.setSystemTime(new Date(2026, 7, 18, 9));
  act(() => void window.dispatchEvent(new Event("focus")));
  expect(current()).toBe("0");
});
