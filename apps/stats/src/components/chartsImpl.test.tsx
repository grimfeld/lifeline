// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Entry, Stat } from "../domain/types";
import { AdditiveChart } from "./chartsImpl";

/** The daily chart names its Quota line in HTML beside the chart, where no bar can be drawn over it. */
let root: Root | undefined;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has none, and the chart's container watches its size; with no size, no SVG is drawn.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});

const now = new Date(2026, 7, 16, 15);
const entries = [{ id: "e1", statId: "s1", value: 120, item: "", ts: new Date(2026, 7, 16, 12).toISOString() } as Entry];
function show(quota: number) {
  const stat = { id: "s1", title: "Push-ups", kind: "additive", unit: "push-ups", color: "blue", quota } as Stat;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(<AdditiveChart stat={stat} entries={entries} period="month" now={now} />));
}
const text = () => document.body.textContent!;

it("names the quota in daily mode only", () => {
  show(100);
  expect(text()).toContain("Daily quota 100");
  act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "cumulative")!.click());
  expect(text()).not.toContain("Daily quota");
});

it("says nothing of a quota a Stat doesn't have", () => {
  show(0);
  expect(text()).not.toContain("Daily quota");
});
