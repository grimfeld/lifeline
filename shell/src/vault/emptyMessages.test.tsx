// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { documentsTable, initApps, putDocument, useLinkIndex, type CardProps, type DocumentTypeDef } from "@lifeline/core";
import { LinksPanel } from "@lifeline/editor";
import { GraphCard } from "../surfaces/GraphCard";
import { ReportCard } from "../surfaces/ReportCard";
import { FileTree } from "./FileTree";
import { SearchPane } from "./SearchPane";
import { TagsPane } from "./TagsPane";
import { VaultDocPage } from "./VaultDocPage";

/** What the Vault, the links panel and the Document Cards say when there is nothing: never while the store is still being read. */

const page: DocumentTypeDef = { id: "page", label: "Pages", singular: "Page", titleRule: "name", body: "optional", fields: [], builtIn: true, linkable: true };
initApps([{ id: "a", title: "A", types: [page], screens: [], cards: [], commands: [] }]);

let root: Root;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});
beforeEach(() => documentsTable().clear());
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
afterEach(async () => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  await wait(5);
});

/** Draws the screen over the store as it is; gives everything it said on the way, and once settled. */
async function drawn(screen: ReactNode, path = "/") {
  const said: string[] = [];
  const watch = new MutationObserver(() => said.push(document.body.textContent ?? ""));
  watch.observe(document.body, { childList: true, subtree: true, characterData: true });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/d/:id" element={screen} /><Route path="*" element={screen} /></Routes></MemoryRouter>));
  said.push(document.body.textContent ?? "");
  await wait(150);
  watch.disconnect();
  return { said: said.join("\n"), settled: document.body.textContent ?? "" };
}

const card = (settings: Record<string, unknown>) => ({ settings, configure: () => {} }) as unknown as CardProps;
function Links({ id }: { id: string }) {
  return <LinksPanel docId={id} index={useLinkIndex()} onOpen={() => {}} />;
}
const CASES: { name: string; screen: ReactNode; path?: string; says: string }[] = [
  { name: "the tree", screen: <FileTree />, says: "Nothing in the Vault yet." },
  { name: "the Tags", screen: <TagsPane />, says: "No #tags yet." },
  { name: "the count of Tags", screen: <TagsPane />, says: "Tags · 0" },
  { name: "a Document's page", screen: <VaultDocPage />, path: "/d/a", says: "Document not found." },
  { name: "a Document's page beside the tree", screen: <><FileTree /><VaultDocPage /></>, path: "/d/a", says: "Document not found." },
  { name: "Backlinks", screen: <Links id="a" />, says: "Nothing links here yet." },
  { name: "the count of Backlinks", screen: <Links id="a" />, says: "Backlinks · 0" },
  { name: "the Graph Card", screen: <GraphCard {...card({ doc: "a" })} />, says: "This Document is gone." },
  { name: "the Report Card", screen: <ReportCard {...card({ kind: "count", doc: "a" })} />, says: "Choose a Document…" },
];

it.each(CASES)("$name says there is nothing only when there is", async ({ screen, path, says }) => {
  await putDocument({ id: "a", type: "page", title: "Alpha", body: "Some text", tags: ["kept"] });
  await putDocument({ id: "b", type: "page", title: "Beta", body: "See [[Alpha]]" });
  const full = await drawn(screen, path);
  expect(full.said).not.toContain(says);
  act(() => root.unmount());
  await documentsTable().clear();
  await wait(5);
  expect((await drawn(screen, path)).settled).toContain(says);
});

it("a page opened while the Tags already hold the link index is not called missing", async () => {
  await putDocument({ id: "a", type: "page", title: "Alpha", body: "Some text" });
  await drawn(<TagsPane />);
  const tags = root;
  const { said } = await drawn(<VaultDocPage />, "/d/a");
  act(() => tags.unmount());
  expect(said).not.toContain("Document not found.");
});

it("Search says nothing matches only once it has looked", async () => {
  await putDocument({ id: "a", type: "page", title: "Alpha", body: "" });
  await drawn(<SearchPane />);
  const input = document.querySelector("input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "zzz");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await vi.waitFor(() => expect(document.body.textContent).toContain("No matches."));
});
