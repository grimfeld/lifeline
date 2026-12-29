// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { documentsTable, initApps, putDocument } from "@lifeline/core";

/** The Journal's pages are drawn on the sheet and its surround, a Day's date in its own type: tokens a theme may set (#885). */

// The body's editor is its own business; the date it is given is the Journal's.
vi.mock("@lifeline/editor", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lifeline/editor")>()),
  DocumentEditor: ({ dateHeading }: { dateHeading?: ReactNode }) => (
    <div data-testid="editor">
      <h1>{dateHeading}</h1>
    </div>
  ),
}));

import { notesApp } from "../index";
import { JournalScreen } from "./JournalScreen";
import { PeriodScreen } from "./PeriodScreen";
import { JournalDocScreen } from "./TypesScreen";

initApps([notesApp]);

let root: Root | null = null;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = () => {};
});
afterEach(async () => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
  await documentsTable().clear();
});

function open(screen: ReactNode, path: string, at: string) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(<MemoryRouter initialEntries={[at]}><Routes><Route path={path} element={screen} /></Routes></MemoryRouter>));
}
const shown = (selector: string) =>
  vi.waitFor(async () => {
    const el = document.querySelector(selector);
    if (!el) await act(() => new Promise<void>((r) => setTimeout(r, 1)));
    expect(el).not.toBeNull();
    return el!;
  });

it("writes a Day on the sheet, inside its surround, its date in the Day's own type", async () => {
  await putDocument({ type: "daily", title: "2025-03-02", folder: "Journal/2025", body: "Words" });
  open(<JournalScreen />, "/", "/?d=2025-03-02");
  const editor = await shown("[data-testid=editor]");
  expect(editor.closest(".page-sheet")?.closest(".bg-page-surround")).toBeTruthy();
  expect(editor.querySelector(".title-day")?.textContent).toContain("2025");
  expect(editor.querySelector(".title-day")?.hasAttribute("data-long")).toBe(false);
});

it("keeps an unwritten date on the same sheet, in the same type", async () => {
  open(<JournalScreen />, "/", "/?d=2025-03-02");
  const date = await shown(".page-sheet .title-day");
  expect(date.closest(".bg-page-surround")).toBeTruthy();
});

it.each(["days", "month", "year"])("draws a surround at %s only where a Day is read down the page", async (distance) => {
  open(<JournalScreen />, "/", `/?d=2025-03-02&z=${distance}`);
  await shown("[aria-label=Distance]");
  expect(!!document.querySelector(".bg-page-surround")).toBe(distance === "days");
  expect(document.querySelector(".page-sheet")).toBeNull();
});

// A theme may set these in its titles' font and what a person wrote in its reading font (#885).
it("draws the month's and its picked Day's titles, and the Days', in the type of a page's parts", async () => {
  await putDocument({ type: "daily", title: "2025-03-02", folder: "Journal/2025", body: "Words" });
  await putDocument({ type: "daily", title: "2025-03-01", folder: "Journal/2025", body: "Rain" });
  open(<JournalScreen />, "/", "/?d=2025-03-02&z=month");
  expect((await shown("section > h2.title-part")).textContent).toContain("2025");
  expect((await shown("[aria-label='Picked Day'] > .title-part-day")).textContent).toContain("2");
  act(() => root?.unmount());
  open(<JournalScreen />, "/", "/?d=2025-03-02&z=days");
  await shown("[data-date='2025-03-02'] > .title-part-day");
  await shown("[data-date='2025-03-01'] .title-part-sm");
  expect((await shown("[data-date='2025-03-01'] .font-reading")).textContent).toBe("Rain");
});

it("writes a review on the sheet, inside its surround", async () => {
  await putDocument({ type: "week", title: "2025-W09", folder: "Journal/2025", body: "Words" });
  open(<PeriodScreen />, "/:key", "/2025-W09");
  const editor = await shown("[data-testid=editor]");
  expect(editor.closest(".page-sheet")?.closest(".bg-page-surround")).toBeTruthy();
  // Its title is a review's, which a theme may set as it sets a Day's date.
  expect(editor.closest(".title-review")).toBeTruthy();
});

it("writes a page of the Journal's own on the sheet, inside its surround", async () => {
  await putDocument({ id: "d", type: "template", title: "My week", forType: "week", body: "" });
  open(<JournalDocScreen />, "/:id", "/d");
  const editor = await shown("[data-testid=editor]");
  expect(editor.closest(".page-sheet")?.closest(".bg-page-surround")).toBeTruthy();
});
