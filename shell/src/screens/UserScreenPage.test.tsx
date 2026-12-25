// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { currentWorkspaceId, initApps, put, type UserScreen } from "@lifeline/core";
import { UserScreenPage } from "./UserScreenPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// What jsdom lacks and the page's layout asks for.
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
initApps([]);

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});

/** What the page says for a Screen with these Tags. */
async function textWith(tags: string[]): Promise<string> {
  await put<UserScreen>("screens", { id: "s1", name: "Home", layout: [], sort: 0, tags, workspace: currentWorkspaceId() });
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(<MemoryRouter initialEntries={["/screen/s1"]}><Routes><Route path="/screen/:id" element={<UserScreenPage />} /></Routes></MemoryRouter>));
  await vi.waitFor(async () => {
    await act(() => new Promise<void>((r) => setTimeout(r, 5)));
    expect(host.textContent).toContain("Home");
  });
  return host.textContent ?? "";
}

it("draws nothing under the title of a Screen with an empty Tag list", async () => {
  expect(await textWith([])).not.toContain("0");
});

it("draws the Tags of a Screen that has some", async () => {
  expect(await textWith(["garden"])).toContain("garden");
});
