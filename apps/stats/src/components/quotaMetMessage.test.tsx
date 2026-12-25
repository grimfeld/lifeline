// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { documentsTable, initApps } from "@lifeline/core";
import { toast } from "@lifeline/ui";
import { statsApp } from "../index";
import type { Stat } from "../domain/types";
import { AddEntryDialog } from "./AddEntryDialog";
import { QuickLogButton } from "./StatCard";

/** The quick-log button and the Log dialog confirm the log that meets the Daily quota (ADR 0139). */
let root: Root;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.matchMedia ??= (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
  initApps([statsApp]);
});
afterEach(async () => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  await documentsTable().clear();
});

const stat = { id: "s1", title: "Push-ups", kind: "additive", unit: "push-ups", color: "blue", defaultIncrement: 60, quota: 100, universeSize: 0, items: [], tags: [] } as unknown as Stat;

async function press(ui: React.ReactNode, find: () => HTMLElement) {
  const said = vi.spyOn(toast, "success");
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(ui));
  const messages: unknown[] = [];
  for (let n = 1; n <= 3; n++) {
    await act(async () => find().click());
    for (let i = 0; i < 100 && said.mock.calls.length < n; i++) await act(() => new Promise((r) => setTimeout(r, 10)));
    messages.push(said.mock.calls[n - 1]?.[0]);
  }
  return messages;
}

it("the quick-log button says it once, on the log that crosses", async () => {
  const messages = await press(<QuickLogButton stat={stat} entries={[]} />, () => document.querySelector('[aria-label="Log Push-ups"]')!);
  expect(messages).toEqual(["+60 Push-ups", "Push-ups: daily quota met, 120 / 100", "+60 Push-ups"]);
});

it("so does the Log dialog", async () => {
  const messages = await press(<AddEntryDialog open onOpenChange={() => {}} stat={stat} entries={[]} />, () => [...document.querySelectorAll("button")].find((b) => b.textContent === "Log")!);
  expect(messages).toEqual(["Push-ups: 60 push-ups logged", "Push-ups: daily quota met, 120 / 100", "Push-ups: 60 push-ups logged"]);
});
