// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LinkIndex } from "@lifeline/core";

// A neighbourhood of two, so the panel shows; the graph's drawing is not under test.
vi.mock("@lifeline/core", async (actual) => ({
  ...(await actual<typeof import("@lifeline/core")>()),
  useDocumentTypes: () => [],
  buildLocalGraph: () => ({ nodes: [{ id: "d:a" }, { id: "d:b" }], edges: [] }),
}));
vi.mock("@lifeline/ui", async (actual) => ({
  ...(await actual<typeof import("@lifeline/ui")>()),
  useNarrow: () => false,
  GraphView: () => <div />,
}));

import { LocalGraphPanel } from "./LocalGraphPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const render = () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<LocalGraphPanel docId="a" index={{ byId: new Map() } as unknown as LinkIndex} onOpen={() => {}} />));
  return host;
};
const step = (host: HTMLElement, name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label='${name}']`);

/** The graph's one or two steps, named for a screen reader; their sizes (44 px under a thumb) are measured by the e2e (journal-navigation.spec.ts). */
describe("the local graph's steps", () => {
  it("are kit Buttons named 1 step and 2 steps, showing their digits, the picked one pressed", () => {
    const host = render();
    const one = step(host, "1 step")!;
    const two = step(host, "2 steps")!;
    expect([one.textContent, two.textContent]).toEqual(["1", "2"]);
    expect([one.getAttribute("aria-pressed"), two.getAttribute("aria-pressed")]).toEqual(["true", "false"]);
    act(() => two.click());
    expect([one.getAttribute("aria-pressed"), two.getAttribute("aria-pressed")]).toEqual(["false", "true"]);
  });
});
