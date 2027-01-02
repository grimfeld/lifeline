// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { initApps } from "@lifeline/core";
import { KindSwitches } from "./CalendarFilter";
import { CalendarSettings } from "./CalendarSettings";

// The Calendar's Settings show Filter's kind switches (`KindSwitches`), and
// both read and write the same choice.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

initApps(["calendar", "tasks", "sources"].map((id) => ({ id, title: id, types: [], screens: [], cards: [], commands: [] })));

const switches = (host: Element) =>
  [...host.querySelectorAll("[role=checkbox]")].map((box) => [box.closest("label")!.textContent, box.getAttribute("aria-checked")]);

it("lists Filter's switches, and each follows the other", async () => {
  const filter = document.body.appendChild(document.createElement("div"));
  const settings = document.body.appendChild(document.createElement("div"));
  const roots = [createRoot(filter), createRoot(settings)] as const;
  await act(async () => {
    roots[0].render(<KindSwitches />);
    roots[1].render(<CalendarSettings />);
  });
  const toggle = (host: Element, title: string) =>
    act(() => [...host.querySelectorAll("label")].find((l) => l.textContent === title)!.querySelector<HTMLElement>("[role=checkbox]")!.click());

  expect(switches(settings)).toEqual([["Events", "true"], ["Tasks", "true"], ["Subscriptions", "true"]]);
  toggle(settings, "Events");
  expect(switches(filter)).toEqual([["Events", "false"], ["Tasks", "true"], ["Subscriptions", "true"]]);
  toggle(filter, "Tasks");
  expect(switches(settings)).toEqual([["Events", "false"], ["Tasks", "false"], ["Subscriptions", "true"]]);
  act(() => roots.forEach((r) => r.unmount()));
});
