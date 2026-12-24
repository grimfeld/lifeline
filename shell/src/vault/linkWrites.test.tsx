// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { buildLinkIndex, allDocuments, allDocumentTypes, documentsOf, documentsTable, getDocument, initApps, peekStack, putDocument, type DocumentTypeDef, type LinkIndex } from "@lifeline/core";
import { LinksPanel, useOpenLinkRef } from "@lifeline/editor";

/** What the links beside a body write, when the Documents they were worked out from have changed since. */

const type = (id: string): DocumentTypeDef => ({ id, label: id, titleRule: "name", body: "optional", fields: [], builtIn: true, linkable: true });
initApps([{ id: "a", title: "A", types: [type("person"), type("page"), type("thought")], screens: [], cards: [], commands: [] }]);

let root: Root | null = null;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(async () => {
  await documentsTable().clear();
  await putDocument({ id: "marie", type: "person", title: "Marie Curie" });
  await putDocument({ id: "pierre", type: "person", title: "Pierre Curie" });
  await putDocument({ id: "day", type: "page", title: "Day one", body: "Lunch with Marie Curie and Pierre Curie" });
  await putDocument({ id: "eve", type: "page", title: "Day two", body: "Marie Curie called, then Marie Curie left" });
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const indexNow = async () => buildLinkIndex(await allDocuments(), allDocumentTypes());
const body = async (id: string) => (await getDocument(id))?.body;

function draw(docId: string, index: LinkIndex) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(<LinksPanel docId={docId} index={index} onOpen={() => {}} />));
}
const button = (name: string, nth = 0) => [...document.querySelectorAll<HTMLElement>("button")].filter((b) => b.textContent === name)[nth]!;
async function press(name: string, nth = 0) {
  act(() => button(name, nth).click());
  await wait(50);
}
const later = (id: string, title: string, text: string) => putDocument({ id, type: "page", title, body: text });

it("links a mention, every mention, and the names in a body", async () => {
  draw("marie", await indexNow());
  await press("Link");
  expect(await body("day")).toBe("Lunch with [[Marie Curie]] and Pierre Curie");
  act(() => root!.unmount());

  draw("marie", await indexNow());
  await press("Link all (2)");
  await press("Link", 2);
  expect(await body("eve")).toBe("[[Marie Curie]] called, then [[Marie Curie]] left");
  act(() => root!.unmount());

  draw("day", await indexNow());
  await press("Link");
  expect(await body("day")).toBe("Lunch with [[Marie Curie]] and [[Pierre Curie]]");
});

it("Link on an unlinked mention keeps text written since the panel read it", async () => {
  draw("marie", await indexNow());
  await later("day", "Day one", "Rain. Lunch with Marie Curie and Pierre Curie");
  await press("Link");
  expect(await body("day")).toBe("Rain. Lunch with Marie Curie and Pierre Curie");
});

it("Link all keeps text written since, and links the pages that have not changed", async () => {
  draw("marie", await indexNow());
  await later("day", "Day one", "Rain. Lunch with Marie Curie and Pierre Curie");
  await press("Link all (3)");
  await press("Link", 3);
  expect(await body("day")).toBe("Rain. Lunch with Marie Curie and Pierre Curie");
  expect(await body("eve")).toBe("[[Marie Curie]] called, then [[Marie Curie]] left");
});

it("Unlinked names keep text written since, one by one and all at once", async () => {
  draw("day", await indexNow());
  await later("day", "Day one", "Rain. Lunch with Marie Curie and Pierre Curie");
  await press("Link");
  await press("Link all");
  expect(await body("day")).toBe("Rain. Lunch with Marie Curie and Pierre Curie");
});

it("following a link before the Documents are read opens the one it names, and makes none", async () => {
  function Follow() {
    const open = useOpenLinkRef(buildLinkIndex([], []));
    return <button onClick={() => open({ kind: "unresolved", name: "Marie Curie" }, "Marie Curie")}>Follow</button>;
  }
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => {
    root!.render(<MemoryRouter><Follow /></MemoryRouter>);
  });
  act(() => button("Follow").click());
  await vi.waitFor(async () => {
    await wait(5);
    expect(peekStack()).toEqual(["marie"]);
  });
  expect(await documentsOf("thought")).toEqual([]);
});
