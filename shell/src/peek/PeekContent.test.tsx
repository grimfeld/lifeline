// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { getDocument, initApps, patchDocument, putDocument, type AppManifest, type Document, type DocumentTypeDef } from "@lifeline/core";
import { PeekContent } from "./PeekContent";

const toasts = vi.hoisted(() => [] as { message: string; undo: () => void }[]);
vi.mock("@lifeline/ui", async (actual) => {
  const ui = await actual<typeof import("@lifeline/ui")>();
  return { ...ui, toast: Object.assign(() => {}, ui.toast, { success: (message: string, o: { action: { onClick: () => void } }) => toasts.push({ message, undo: o.action.onClick }) }) };
});

const def: DocumentTypeDef = { id: "thing", label: "Thing", titleRule: "name", body: "none", fields: [], builtIn: true };
const page: DocumentTypeDef = { id: "page", label: "Pages", titleRule: "name", body: "optional", fields: [], builtIn: true };
const doc = { id: "d1", type: "thing", title: "A thing", body: "" } as Document;

const panels: NonNullable<AppManifest["documentPanels"]> = [
  { id: "a.opted", peek: true, component: () => <p>Opted-in panel</p> },
  { id: "a.editor", component: () => <p>Editor-only panel</p> },
  { id: "a.silent", peek: true, component: () => null },
  { id: "a.second", peek: true, component: () => <p>Second panel</p> },
];
initApps([{ id: "a", title: "A", types: [def, page], screens: [], cards: [], commands: [], documentPanels: panels }]);

let root: Root | null = null;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});

async function draw(): Promise<HTMLElement> {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(<MemoryRouter><PeekContent doc={doc} def={def} /></MemoryRouter>));
  return host;
}

it("draws a panel that opts into the Peek, in registry order, and no editor-only one", async () => {
  const host = await draw();
  const text = host.textContent ?? "";
  expect(text).toContain("Opted-in panel");
  expect(text).not.toContain("Editor-only panel");
  expect(text.indexOf("Opted-in panel")).toBeLessThan(text.indexOf("Second panel"));
});

it("leaves nothing behind for a panel that returns null", async () => {
  const host = await draw();
  const filled = [...host.querySelectorAll("[data-peek-panel]")].filter((el) => el.childNodes.length > 0);
  expect(filled).toHaveLength(2);
});

/** A task ticked in a Peek (#908): from the body stored when it is written, so nothing written meanwhile is lost. */
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const until = (check: () => void | Promise<void>) => vi.waitFor(async () => (await wait(5), await check()));
const boxes = () => [...document.querySelectorAll<HTMLElement>("[role=checkbox][data-task]")];
const stored = async (id: string) => (await getDocument(id))?.body;
async function peek(doc: Document, onWrite?: () => void) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(<MemoryRouter><PeekContent doc={doc} def={page} onWrite={onWrite} /></MemoryRouter>));
  await until(() => expect(document.querySelector(".prose-note li")).not.toBeNull());
}

it("keeps both of two quick ticks, made before the Peek has drawn the first", async () => {
  const doc = await putDocument({ type: "page", title: "Groceries", body: "- [ ] milk\n- [ ] eggs" });
  await peek(doc, () => {});
  const [milk, eggs] = boxes();
  act(() => (milk!.click(), eggs!.click()));
  await until(async () => expect(await stored(doc.id)).toBe("- [x] milk\n- [x] eggs"));
});

it("an Undo pressed once the Peek's body is gone flips that line alone in what is stored then", async () => {
  const doc = await putDocument({ type: "page", title: "Groceries", body: "- [ ] milk\n- [ ] eggs" });
  await peek(doc, () => {});
  act(() => boxes()[0]!.click());
  await until(async () => expect(await stored(doc.id)).toBe("- [x] milk\n- [ ] eggs"));
  act(() => root!.unmount());
  root = null;
  await patchDocument(doc.id, { body: "- [x] milk\n- [ ] eggs\nand bread" });
  act(() => toasts.at(-1)!.undo());
  await until(async () => expect(await stored(doc.id)).toBe("- [ ] milk\n- [ ] eggs\nand bread"));
});

it("draws no box to tick in a Peek that may not write, or on a page in Private", async () => {
  await peek(await putDocument({ type: "page", title: "Read only", body: "- [ ] a" }));
  expect(boxes()).toEqual([]);
  act(() => root!.unmount());
  await peek(await putDocument({ type: "page", title: "Diary", body: "- [ ] b", folder: "Private" }), () => {});
  expect(boxes()).toEqual([]);
});
