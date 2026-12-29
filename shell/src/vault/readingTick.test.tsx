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

const draw = (doc: Document, save?: (next: Document) => Promise<unknown>) =>
  act(async () => root!.render(<MemoryRouter><DocumentEditor doc={doc} def={def} index={buildLinkIndex([doc], [def])} showPanel={false} linksPanel={false} save={save} /></MemoryRouter>));

/** The Document in its editor, in reading mode. */
async function read(doc: Document, save?: (next: Document) => Promise<unknown>) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await draw(doc, save);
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

it("an Undo pressed while the editor is open keeps the tags the page has by then", async () => {
  const doc = await putDocument({ type: "page", title: "Errands", body: "- [ ] post #home", tags: ["errand"] });
  await read(doc);
  act(() => boxes()[0]!.click());
  await until(async () => expect(await stored(doc.id)).toBe("- [x] post #home"));
  // A tag added since, and the page drawn again with it.
  await patchDocument(doc.id, { tags: [...(await getDocument(doc.id))!.tags, "later"] });
  const now = (await getDocument(doc.id))!;
  await draw(now);
  act(() => toasts.at(-1)!.undo());
  await until(async () => expect(await stored(doc.id)).toBe("- [ ] post #home"));
  expect([...(await getDocument(doc.id))!.tags].sort()).toEqual(["errand", "home", "later"]);
});

it("draws no box to tick on a page in Private", async () => {
  const doc = await putDocument({ type: "page", title: "Diary", body: "- [ ] secret", folder: "Private" });
  await read(doc);
  expect(boxes()).toEqual([]);
  expect(document.querySelector<HTMLInputElement>(".prose-note input[type=checkbox]")?.disabled).toBe(true);
});

/** A save each write of which waits to be let through, or refused, by hand. */
function gate() {
  const sent: { next: Document; land: () => void; refuse: () => void }[] = [];
  const save = async (next: Document) => {
    await new Promise<void>((yes, no) => sent.push({ next, land: yes, refuse: () => no(new Error("The disk is full")) }));
    await putDocument(next);
  };
  return { sent, save };
}

it("saves one at a time: a tick made while another's save is on its way waits for it, and keeps both", async () => {
  const doc = await putDocument({ type: "page", title: "Groceries", body: "- [ ] milk\n- [ ] eggs" });
  const { sent, save } = gate();
  await read(doc, save);
  act(() => boxes()[0]!.click());
  act(() => boxes()[1]!.click());
  await wait(20);
  expect(sent.map((s) => s.next.body)).toEqual(["- [x] milk\n- [ ] eggs"]);
  await act(async () => sent[0]!.land());
  await until(() => expect(sent).toHaveLength(2));
  expect(sent[1]!.next.body).toBe("- [x] milk\n- [x] eggs");
  await act(async () => sent[1]!.land());
  await until(async () => expect(await stored(doc.id)).toBe("- [x] milk\n- [x] eggs"));
});

it("a tick whose save fails says Not saved yet, and is saved by the next try with what was ticked since", async () => {
  const doc = await putDocument({ type: "page", title: "Groceries", body: "- [ ] milk\n- [ ] eggs" });
  const { sent, save } = gate();
  await read(doc, save);
  act(() => boxes()[0]!.click());
  await act(async () => sent[0]!.refuse());
  expect(document.querySelector("[data-save-status]")!.textContent).toContain("Not saved yet");
  act(() => boxes()[1]!.click());
  await until(() => expect(sent).toHaveLength(2));
  expect(sent[1]!.next.body).toBe("- [x] milk\n- [x] eggs");
  await act(async () => sent[1]!.land());
  await until(() => expect(document.querySelector("[data-save-status]")!.textContent).toBe(""));
});

it("an Undo pressed after leaving, the tick's save still on its way, waits for it and is not written over", async () => {
  const doc = await putDocument({ type: "page", title: "Groceries", body: "- [ ] milk" });
  const { sent, save } = gate();
  await read(doc, save);
  await act(async () => boxes()[0]!.click());
  act(() => root!.unmount());
  root = null;
  act(() => toasts.at(-1)!.undo());
  await wait(20);
  await act(async () => sent[0]!.land());
  await until(async () => expect((await getDocument(doc.id))!.updatedAt).not.toBe(doc.updatedAt));
  await wait(50);
  expect(await stored(doc.id)).toBe("- [ ] milk");
});

it("a tick never puts back a Tag's older list while the newer one is being saved", async () => {
  const doc = await putDocument({ type: "page", title: "Groceries", body: "- [ ] milk", tags: ["errand"] });
  const { sent, save } = gate();
  await read(doc, save);
  act(() => document.querySelector<HTMLElement>("[aria-label='Remove tag errand']")!.click());
  await until(() => expect(sent).toHaveLength(1));
  expect(sent[0]!.next.tags).toEqual([]);
  act(() => boxes()[0]!.click());
  await act(async () => sent[0]!.land());
  await until(() => expect(sent).toHaveLength(2));
  expect(sent[1]!.next).toMatchObject({ body: "- [x] milk", tags: [] });
});
