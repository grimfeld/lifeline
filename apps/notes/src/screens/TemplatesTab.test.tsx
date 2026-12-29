// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { documentsTable, getDocument, initApps, putDocument } from "@lifeline/core";
import { toast } from "@lifeline/ui";
import { notesApp } from "../index";
import { TemplatesTab } from "./TemplatesScreen";

/** Templates' Make default (ADR 0148): the swap itself is Core's, tested in `defaultTemplate.test.ts`. */

initApps([notesApp]);

let root: Root | null = null;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = () => {};
});
beforeEach(() => documentsTable().clear());
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
function open() {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(<MemoryRouter><TemplatesTab /></MemoryRouter>));
}
const makeDefaults = () => [...document.querySelectorAll<HTMLButtonElement>("button")].filter((b) => b.textContent === "Make default");

it("offers Make default on each Template of a type but its default, and makes it the default", async () => {
  await putDocument({ id: "old", type: "template", title: "week", forType: "week", body: "old" });
  await putDocument({ id: "new", type: "template", title: "Short week", forType: "week", body: "new" });
  open();
  await vi.waitFor(async () => {
    await wait(1);
    expect(makeDefaults()).toHaveLength(1);
  });
  expect(makeDefaults()[0]!.getAttribute("aria-label")).toBe("Make default: Short week");
  act(() => makeDefaults()[0]!.click());
  await vi.waitFor(async () => {
    await wait(1);
    expect((await getDocument("new"))?.title).toBe("week");
  });
  expect((await getDocument("old"))?.title).toBe("Week (previous default)");
});

it("leaves the focus on the new default, its button being gone", async () => {
  await putDocument({ id: "old", type: "template", title: "week", forType: "week", body: "old" });
  await putDocument({ id: "new", type: "template", title: "Short week", forType: "week", body: "new" });
  open();
  await vi.waitFor(async () => {
    await wait(1);
    expect(makeDefaults()).toHaveLength(1);
  });
  makeDefaults()[0]!.focus();
  act(() => makeDefaults()[0]!.click());
  await vi.waitFor(async () => {
    await wait(1);
    expect(document.activeElement?.getAttribute("href")).toBe("/app/journal/d/new");
  });
  expect(document.activeElement?.textContent).toBe("week");
});

it("says so when the save fails, and changes nothing", async () => {
  await putDocument({ id: "old", type: "template", title: "week", forType: "week", body: "old" });
  await putDocument({ id: "new", type: "template", title: "Short week", forType: "week", body: "new" });
  const error = vi.spyOn(toast, "error").mockImplementation(() => "");
  const refuse = () => {
    throw new Error("disk full");
  };
  documentsTable().hook("updating", refuse);
  try {
    open();
    await vi.waitFor(async () => {
      await wait(1);
      expect(makeDefaults()).toHaveLength(1);
    });
    act(() => makeDefaults()[0]!.click());
    await vi.waitFor(async () => {
      await wait(1);
      expect(error).toHaveBeenCalled();
    });
  } finally {
    documentsTable().hook("updating").unsubscribe(refuse);
  }
  expect((await getDocument("new"))?.title).toBe("Short week");
  expect((await getDocument("old"))?.title).toBe("week");
});
