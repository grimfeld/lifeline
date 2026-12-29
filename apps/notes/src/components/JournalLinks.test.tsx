// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LinkIndex } from "@lifeline/core";

// The editor's sections stand in for themselves: what is under test is which of them a Journal page shows.
vi.mock("@lifeline/editor", () => ({
  useOpenLinkRef: () => () => {},
  UnlinkedNamesSection: () => <section aria-label="Unlinked names" />,
  BacklinksSection: () => <section aria-label="Backlinks" />,
  LocalGraphPanel: () => <section aria-label="Graph" />,
}));

import { JournalLinks } from "./JournalLinks";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const index = { byId: new Map() } as unknown as LinkIndex;
const render = (graph?: boolean) => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<JournalLinks docId="d1" index={index} graph={graph} />));
  return host;
};
const graph = (host: HTMLElement) => host.querySelector("[aria-label='Graph']");

/** The local graph is the Day's, in its margin (spec #888); a Week, Month, Quarter or Year shows its links without one. */
describe("a Journal page's links", () => {
  it("show the local graph beside a Day, whose margin asks for it", () => {
    expect(graph(render(true))).not.toBeNull();
  });

  it("show no graph on a period's page, which doesn't ask", () => {
    const host = render();
    expect(host.querySelector("[aria-label='Backlinks']")).not.toBeNull();
    expect(graph(host)).toBeNull();
  });
});
