// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Entry, Stat } from "../domain/types";
import { QuotaToday } from "./QuotaToday";

let root: Root | undefined;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});

const stat = { id: "s1", title: "Push-ups", kind: "additive", unit: "push-ups", quota: 100 } as Stat;
const e = (day: number, value: number) => ({ id: `${day}`, statId: "s1", value, item: "", ts: new Date(2026, 7, day, 12).toISOString() }) as Entry;
function show(entries: Entry[]) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(<QuotaToday stat={stat} entries={entries} now={new Date(2026, 7, 16, 15)} />));
  return document.body.textContent!.replace(/\s+/g, " ");
}

it("shows no Streak before the quota was ever met", () => {
  const text = show([]);
  expect(text).toContain("0 / 100 push-ups today");
  expect(text).not.toContain("day streak");
});

it("keeps the best Streak once the current one is broken", () => {
  expect(show([e(10, 100)])).toContain("0 day streak · best 1");
});
