// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { initApps, putDocument } from "@lifeline/core";

/** A Memory's page is drawn on the sheet and its surround, tokens a theme may set (#885). */

vi.mock("@lifeline/editor", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lifeline/editor")>()),
  DocumentEditor: () => <div data-testid="editor" />,
}));

import { memoriesApp } from "../index";
import { MEMORY } from "../domain/types";
import { MemoryScreen } from "./MemoryScreen";

initApps([memoriesApp]);

it("writes a Memory on the sheet, inside its surround", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  await putDocument({ id: "m", type: MEMORY, title: "The lake", date: "2025-03-02", body: "Cold" });
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<MemoryRouter initialEntries={["/m"]}><Routes><Route path="/:id" element={<MemoryScreen />} /></Routes></MemoryRouter>));
  await vi.waitFor(async () => {
    await act(() => new Promise<void>((r) => setTimeout(r, 1)));
    expect(document.querySelector("[data-testid=editor]")).not.toBeNull();
  }, { timeout: 4000 }); // a busy runner takes more than the usual second to draw the first page
  expect(document.querySelector("[data-testid=editor]")!.closest(".page-sheet")?.closest(".bg-page-surround")).toBeTruthy();
  act(() => root.unmount());
});
