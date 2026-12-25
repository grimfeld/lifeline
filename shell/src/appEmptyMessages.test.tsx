// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { addDays, db, documentsTable, initApps, putDocument, saveDocumentType, todayStr, type DocumentInput } from "@lifeline/core";
import { APPS } from "./apps";
import { BasesIndex } from "./bases/BasesIndex";

/**
 * What the Apps' pages say of links they do not have: never while the store is
 * still being read. The read of every Document is held back until the page has
 * drawn what it reads by itself, so that state is always there to be seen.
 */

let release = () => {};
let held = Promise.resolve();
const hold = () => void (held = new Promise((r) => (release = r)));

let root: Root;
beforeAll(async () => {
  initApps(APPS);
  db().use({
    stack: "dbcore",
    name: "held-read",
    create: (down) => ({
      ...down,
      table: (name) => {
        const t = down.table(name);
        const query: typeof t.query = async (req) => {
          const rows = await t.query(req);
          if (req.query.index.name === "deleted") await held;
          return rows;
        };
        return name === "documents" ? { ...t, query } : t;
      },
    }),
  });
  db().close();
  await db().open();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});
beforeEach(() => documentsTable().clear());
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
async function close() {
  release();
  act(() => root.unmount());
  document.body.innerHTML = "";
  await wait(5);
}
afterEach(close);

/** Opens an App's screen; gives everything it said until every Document was read and on the way, and once settled. */
async function opened(screen: string, id: string, title: string) {
  const Screen = screen === "bases" ? BasesIndex : APPS.flatMap((a) => a.screens).find((s) => s.id === screen)!.component;
  hold();
  const said: string[] = [];
  const watch = new MutationObserver(() => said.push(document.body.textContent ?? ""));
  watch.observe(document.body, { childList: true, subtree: true, characterData: true });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<MemoryRouter initialEntries={[`/${id}`]}><Routes><Route path="/:id" element={<Screen />} /></Routes></MemoryRouter>));
  await vi.waitFor(async () => {
    await wait(20);
    expect(document.body.textContent).toContain(title);
  }, 5000);
  // A Project keeps what links to it on a tab.
  const tab = [...document.querySelectorAll<HTMLElement>("[role=tab]")].find((t) => t.textContent === "Material");
  if (tab) {
    act(() => void tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })));
    await wait(50);
  }
  said.push(document.body.textContent ?? "");
  release();
  await wait(250);
  watch.disconnect();
  return { said: said.join("\n"), settled: document.body.textContent ?? "" };
}

const day = addDays(todayStr(), -3);
const ada = { id: "ada", type: "contacts_person", title: "Ada", relationship: "friend" };
const cafe = { id: "cafe", type: "atlas_place", title: "Cafe" };
const met = { id: "met", type: "event", title: "Coffee", date: day, endDate: null, start: "10:00", end: "11:00", notes: "", tags: [], with: ["ada"], at: "cafe" };
const shed = { id: "shed", type: "project", title: "Shed" };
const essay = { id: "essay", type: "essay", title: "On sheds" };
const CASES: { name: string; screen: string; doc: DocumentInput; links: DocumentInput[]; says: string[] }[] = [
  { name: "the People home", screen: "contacts.people", doc: ada, links: [met], says: ["Never seen", "drifting"] },
  { name: "a Person", screen: "contacts.person", doc: ada, links: [met], says: ["Nothing links to them yet", "Last seennever"] },
  { name: "a Place", screen: "atlas.place", doc: cafe, links: [met], says: ["Nothing links here yet", "Not visited yet"] },
  { name: "a Project", screen: "projects.detail", doc: shed, links: [{ id: "n", type: "note", title: "Wood", body: "For the [[Shed]]" }], says: ["Nothing links here yet"] },
  {
    name: "an Essay",
    screen: "writer.essay",
    doc: { ...essay, body: "" },
    links: [{ ...essay, body: "See [[Wood]]" }, { id: "n", type: "note", title: "Wood", body: "With [[Nails]]" }, { id: "m", type: "note", title: "Nails", body: "With [[Wood]]" }],
    says: ["Material · 0", "Link Notes, Quotes", "Nothing near the material yet"],
  },
];

it.each(CASES)("$name says nothing links to it only when nothing does", async ({ screen, doc, links, says }) => {
  for (const d of [doc, ...links]) await putDocument(d);
  const linked = await opened(screen, doc.id!, doc.title!);
  for (const s of says) expect(linked.said).not.toContain(s);
  await close();
  await documentsTable().clear();
  await putDocument(doc);
  const alone = await opened(screen, doc.id!, doc.title!);
  for (const s of says) expect(alone.settled).toContain(s);
});

it.each([
  { name: "the Types page", screen: "notes.types", none: "Recipes · 0 here", one: "Recipes · 1" },
  { name: "the Bases list", screen: "bases", none: "Recipes0", one: "Recipes1" },
])("$name counts a type's Documents only once they are read", async ({ screen, none, one }) => {
  await saveDocumentType({ typeId: "recipe", label: "Recipes", icon: "user", folder: "", body: "optional", linkable: true, module: "journal", fields: [], order: 0 });
  await putDocument({ id: "soup", type: "recipe", title: "Soup" });
  const { said, settled } = await opened(screen, "x", "Recipes");
  expect(said).not.toContain(none);
  expect(settled).toContain(one);
});
