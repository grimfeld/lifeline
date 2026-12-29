// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { allDocuments, initApps, putDocument, type DocumentTypeDef, type GraphNode } from "@lifeline/core";
import { LinkOfferHost } from "@lifeline/editor";

// The drawn graph is a canvas; here each node is a button that selects it.
vi.mock("@lifeline/ui", async (actual) => ({
  ...(await actual<typeof import("@lifeline/ui")>()),
  GraphView: ({ nodes, onSelect }: { nodes: GraphNode[]; onSelect: (n: GraphNode) => void }) => (
    <div>
      {nodes.map((n) => (
        <button key={n.id} data-kind={n.kind} onClick={() => onSelect(n)}>
          {n.label}
        </button>
      ))}
    </div>
  ),
}));

import { GraphPage } from "./GraphPage";

const thought: DocumentTypeDef = { id: "thought", label: "Thoughts", titleRule: "name", body: "optional", fields: [], builtIn: true, linkable: true };
initApps([{ id: "a", title: "A", types: [thought], screens: [], cards: [], commands: [] }]);

let root: Root | null = null;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = () => {};
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
/** The offer: the dialog titled "Make …". */
const offer = () => [...document.querySelectorAll<HTMLElement>("[role=dialog]")].find((d) => document.getElementById(d.getAttribute("aria-labelledby") ?? "")?.textContent?.startsWith("Make")) ?? null;
const until = (check: () => void | Promise<void>) => vi.waitFor(async () => (await wait(5), await check()));

/** A Ghost node acts exactly like an unresolved wikilink (ADR 0023): it offers what to make of it (#907), and makes nothing yet. */
it("offers what to make of a ghost when clicked, and makes nothing", async () => {
  await putDocument({ type: "thought", title: "Lunch", body: "with [[Léa Martin]]" });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(<MemoryRouter><GraphPage /><LinkOfferHost /></MemoryRouter>));
  await until(() => expect(document.querySelector("button[data-kind=ghost]")).not.toBeNull());
  const ghost = document.querySelector<HTMLElement>("button[data-kind=ghost]")!;
  act(() => ghost.click());
  await until(() => expect(offer()?.textContent).toContain(`Make “${ghost.textContent}”`));
  await wait(30);
  expect((await allDocuments()).map((d) => d.title)).toEqual(["Lunch"]);
});
