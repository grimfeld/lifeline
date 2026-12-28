// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { documentsOf, documentsTable, getDocument, initApps, putDocument, type CardProps } from "@lifeline/core";
import { PinnedNoteCard } from "../cards/PinnedNoteCard";
import { RandomNoteCard } from "../cards/RandomNoteCard";
import { RecentNotesCard } from "../cards/RecentNotesCard";
import { notesApp } from "../index";
import { PeriodScreen } from "./PeriodScreen";
import { TemplatesScreen } from "./TemplatesScreen";

/** The Journal's screens over a store that changed while none of them was open. */

initApps([notesApp]);

let root: Root | null = null;
beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = () => {};
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  // CodeMirror measures itself through this; jsdom answers by cascading every stylesheet again, in script.
  window.getComputedStyle = () => document.createElement("div").style;
  // The first week drawn loads the body's editor, which holds the thread: over a second on a busy machine, longer than
  // `waitFor` allows, so a case timed out with its edit already stored. Load it before any case is timed.
  await putDocument({ type: "week", title: "2026-W10", body: "" });
  open(<PeriodScreen />);
  while (!document.querySelector(".cm-editor")) await wait(5);
  // Gone from the screen before it closes, so a list wrongly kept from here holds no week a case could edit.
  await documentsTable().clear();
  while (document.querySelector(".cm-editor")) await wait(5);
  await close();
});
beforeEach(() => documentsTable().clear());
afterEach(() => close());

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
function open(screen: ReactNode) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(<MemoryRouter initialEntries={["/2026-W10"]}><Routes><Route path="/:key" element={screen} /><Route path="*" element={null} /></Routes></MemoryRouter>));
}
async function close() {
  act(() => root?.unmount());
  document.body.innerHTML = "";
  await wait(5);
}
/** The control, as soon as the screen shows it. */
const shown = <E extends HTMLElement>(selector: string) =>
  vi.waitFor(async () => {
    const el = document.querySelector<E>(selector);
    if (!el) await wait(1);
    expect(el).not.toBeNull();
    return el!;
  });
function type(el: HTMLInputElement, text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => void el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
}

it("a reopened week, edited as soon as it shows, keeps a line written while it was closed", async () => {
  const week = { id: "w", type: "week", title: "2026-W10", folder: "Journal/2026" };
  await putDocument({ ...week, body: "Monday" });
  open(<PeriodScreen />);
  await shown("#doc-tags");
  await close();

  await putDocument({ ...week, body: "Monday\nTuesday, from the phone" });
  open(<PeriodScreen />);
  type(await shown<HTMLInputElement>("#doc-tags"), "trip");
  await vi.waitFor(async () => {
    await wait(5);
    expect((await getDocument("w"))?.tags).toEqual(["trip"]);
  });
  expect((await getDocument("w"))?.body).toBe("Monday\nTuesday, from the phone");
});

it("adding a Template with no name, before the Templates are read, never makes a second default", async () => {
  await putDocument({ type: "template", title: "My week", forType: "week", body: "" });
  open(<TemplatesScreen />);
  const add = (await shown<HTMLInputElement>("[aria-label='New template for Weeks']")).nextElementSibling as HTMLElement;
  act(() => add.click());
  await wait(100);
  expect((await documentsOf("template")).map((d) => d.title)).toEqual(["My week"]);
});

it("says there is nothing only once the store has been read", async () => {
  await putDocument({ id: "t", type: "thought", title: "Kept", body: "Kept" });
  await putDocument({ type: "daily", title: "2025-03-02", folder: "Journal/2025", body: "A year before" });
  const said: string[] = [];
  const watch = new MutationObserver(() => said.push(document.body.textContent ?? ""));
  watch.observe(document.body, { childList: true, subtree: true, characterData: true });
  const card = { settings: { note: "t", target: "t" } } as unknown as CardProps;
  open(<><RecentNotesCard {...card} /><RandomNoteCard {...card} /><PinnedNoteCard {...card} /><PeriodScreen /></>);
  said.push(document.body.textContent ?? "");
  await vi.waitFor(async () => {
    await wait(5);
    expect(document.body.textContent).toContain("Kept");
  });
  watch.disconnect();
  expect(said.join("\n")).not.toMatch(/No notes yet|No notes to draw from|no longer exists|Nothing from earlier years/);
  // What is true once read is said.
  expect(document.body.textContent).toContain("No review of");
  expect(document.body.textContent).toContain("A year before");
  expect(said[0]).not.toContain("No review of");
});
