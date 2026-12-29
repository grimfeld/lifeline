// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { EditorView } from "@codemirror/view";
import { initApps, type Document, type DocumentTypeDef, type LinkIndex } from "@lifeline/core";
import { DocumentEditor } from "./DocumentEditor";

/** A tick's Undo pressed while the page is being written again: the open editor, the real one, takes it and keeps the new words. */

let undo = () => {};
vi.mock("@lifeline/ui", async (actual) => {
  const ui = await actual<typeof import("@lifeline/ui")>();
  return { ...ui, toast: Object.assign(() => {}, ui.toast, { success: (_: string, o: { action: { onClick: () => void } }) => (undo = o.action.onClick) }) };
});
vi.mock("@lifeline/core", async (original) => ({ ...(await original<typeof import("@lifeline/core")>()), useTagVocabulary: () => [] }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView = () => {};
document.createRange = () => ({ setStart() {}, setEnd() {}, getClientRects: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) }) as unknown as Range;

const def: DocumentTypeDef = { id: "thing", label: "Thing", titleRule: "name", body: "required", fields: [], builtIn: true };
initApps([{ id: "a", title: "A", types: [def], screens: [], cards: [], commands: [] }]);
const index = { byId: new Map() } as unknown as LinkIndex;

let root: Root;
let page: Document;
let stamp = 0;
/** The store: it keeps what it is given and shows it, as the page's live query does. */
const save = async (next: Document) => {
  page = { ...next, updatedAt: String(++stamp) } as Document;
  await draw();
};
const draw = () => act(async () => root.render(<MemoryRouter><DocumentEditor doc={page} def={def} index={index} save={save} showPanel={false} linksPanel={false} /></MemoryRouter>));
const switchMode = () => act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "e", ctrlKey: true })));
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const editor = () => EditorView.findFromDOM(document.querySelector<HTMLElement>(".cm-editor")!)!;
const write = (from: number, insert: string, to = from) => act(async () => editor().dispatch({ changes: { from, to, insert } }));

// The reader and the editor are lazy chunks: loaded here once, so a busy machine's first import
// doesn't race the waits below, which are about the page switching modes.
beforeAll(async () => {
  await Promise.all([import("./MarkdownViewImpl"), import("./MarkdownEditorImpl")]);
});
beforeEach(async () => {
  page = { id: "d1", type: "thing", title: "Trip", body: "- [ ] a\n- [ ] b", tags: [], folder: "", updatedAt: "0" } as unknown as Document;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await draw();
  // Ticked while reading, then the page opened to write in.
  await switchMode();
  await vi.waitFor(async () => (await wait(5), expect(document.querySelector("[data-task]")).not.toBeNull()));
  await act(async () => document.querySelector<HTMLElement>("[data-task]")!.click());
  await switchMode();
  await vi.waitFor(async () => (await wait(5), expect(document.querySelector(".cm-editor")).not.toBeNull()));
  expect(editor().state.doc.toString()).toBe("- [x] a\n- [ ] b");
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

it("unticks the box in the editor too, words just typed and not saved yet, so writing on doesn't tick it again", async () => {
  await write(0, "new words\n");
  await act(async () => undo());
  expect(editor().state.doc.toString()).toBe("new words\n- [ ] a\n- [ ] b");
  await write(editor().state.doc.length, " later");
  await wait(600);
  expect(page.body).toBe("new words\n- [ ] a\n- [ ] b later");
});

it("and once something typed was taken back out", async () => {
  await write(0, "x");
  await write(0, "", 1);
  await act(async () => undo());
  expect(editor().state.doc.toString()).toBe("- [ ] a\n- [ ] b");
});
