// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { buildLinkIndex, documentsTable, getDocument, initApps, patchDocument, putDocument, type Document, type DocumentTypeDef } from "@lifeline/core";
import { DocumentEditor } from "@lifeline/editor";

/** A task ticked in a Document's reading mode (#908): written from the text as it is, and its Undo too, the editor gone or not. */

const toasts = vi.hoisted(() => [] as { message: string; undo: () => void }[]);
vi.mock("@lifeline/ui", async (actual) => {
  const ui = await actual<typeof import("@lifeline/ui")>();
  return { ...ui, toast: Object.assign(() => {}, ui.toast, { success: (message: string, o: { action: { onClick: () => void } }) => toasts.push({ message, undo: o.action.onClick }) }) };
});

const def: DocumentTypeDef = { id: "page", label: "Pages", titleRule: "name", body: "optional", fields: [], builtIn: true, linkable: true };
initApps([{ id: "a", title: "A", types: [def], screens: [], cards: [], commands: [] }]);

let root: Root | null = null;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = () => {};
  document.createRange = () => ({ setStart() {}, setEnd() {}, getClientRects: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) }) as unknown as Range;
});
beforeEach(async () => {
  await documentsTable().clear();
  toasts.length = 0;
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const until = (check: () => void | Promise<void>) => vi.waitFor(async () => (await wait(5), await check()));
const boxes = () => [...document.querySelectorAll<HTMLElement>("[role=checkbox][data-task]")];
const stored = async (id: string) => (await getDocument(id))?.body;

/** The Document in its editor, in reading mode. */
async function read(doc: Document) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(<MemoryRouter><DocumentEditor doc={doc} def={def} index={buildLinkIndex([doc], [def])} showPanel={false} linksPanel={false} /></MemoryRouter>));
  act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "e", ctrlKey: true })));
  await until(() => expect(document.querySelector(".prose-note li")).not.toBeNull());
}

it("ticks a task while reading, and its Undo, pressed once the editor is gone, flips that line alone in what is stored then", async () => {
  const doc = await putDocument({ type: "page", title: "Groceries", body: "- [ ] milk\n- [ ] eggs" });
  await read(doc);
  act(() => boxes()[1]!.click());
  await until(async () => expect(await stored(doc.id)).toBe("- [ ] milk\n- [x] eggs"));
  act(() => root!.unmount());
  root = null;
  // Written meanwhile, elsewhere: a line, and a field.
  await patchDocument(doc.id, { body: "- [ ] milk\n- [x] eggs\n- [ ] bread", rating: 3 });
  act(() => toasts.at(-1)!.undo());
  await until(async () => expect(await stored(doc.id)).toBe("- [ ] milk\n- [ ] eggs\n- [ ] bread"));
  expect((await getDocument(doc.id))?.rating).toBe(3);
});

it("draws no box to tick on a page in Private", async () => {
  const doc = await putDocument({ type: "page", title: "Diary", body: "- [ ] secret", folder: "Private" });
  await read(doc);
  expect(boxes()).toEqual([]);
  expect(document.querySelector<HTMLInputElement>(".prose-note input[type=checkbox]")?.disabled).toBe(true);
});
