// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { createDocument, db, documentsTable, getDocument, initApps, linkIndexBuilds, putDocument, putDocuments, type Document, type DocumentTypeDef, type IntakeDialogProps } from "@lifeline/core";
import { toast } from "@lifeline/ui";
import { SelectionMenu } from "./SelectionMenu";

/** The Selection menu (ADR 0086) as the shell mounts it: always there, and reading the store only while it has a selection. */

const type = (id: string): DocumentTypeDef => ({ id, label: id, titleRule: "name", body: "optional", fields: [], builtIn: true, linkable: true });

/** An Intake's dialog that says what it was handed, and saves on a click. */
function ProbeDialog({ handoff, onOpenChange, onSaved }: IntakeDialogProps) {
  return (
    <section aria-label="Probe dialog">
      {handoff?.title} / {handoff?.text}
      <button onClick={() => (onSaved?.("marie"), onOpenChange(false))}>Save</button>
    </section>
  );
}

initApps([
  { id: "a", title: "A", types: [type("person"), type("page")], screens: [], cards: [], commands: [], intakes: [{ id: "probe", title: "Probe", dialog: ProbeDialog, links: true }] },
]);

let root: Root | null = null;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // What jsdom lacks and the menu (or the kit under it) asks for.
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = () => {};
  Range.prototype.getBoundingClientRect = () => new DOMRect(10, 100, 40, 16);
});

beforeEach(async () => {
  await putDocument({ id: "marie", type: "person", title: "Marie Curie" });
  await putDocument({ id: "day", type: "page", title: "Day one", body: "Lunch with Marie Curie today" });
});

afterEach(() => {
  act(() => root?.unmount());
  window.getSelection()?.removeAllRanges();
  document.body.innerHTML = "";
});

/** The menu beside a rendered body of the Document "day". */
async function draw() {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <MemoryRouter>
        <p data-origin="day">Lunch with Marie Curie today</p>
        <SelectionMenu />
      </MemoryRouter>,
    ),
  );
}

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const until = (check: () => void) => vi.waitFor(async () => (await wait(5), check()));

/** Select `text` in the body, or drop the selection. */
async function select(text: string | null) {
  const sel = window.getSelection()!;
  sel.removeAllRanges();
  if (text) {
    const node = document.querySelector("[data-origin]")!.firstChild!;
    const at = node.textContent!.indexOf(text);
    const range = document.createRange();
    range.setStart(node, at);
    range.setEnd(node, at + text.length);
    sel.addRange(range);
  }
  await act(async () => void document.dispatchEvent(new Event("selectionchange")));
  await wait(30);
}

const trigger = () => document.querySelector<HTMLElement>("button[aria-label='Selection menu']");
const options = () => [...document.querySelectorAll("[role=option]")].map((o) => o.textContent);
const option = (name: string) => [...document.querySelectorAll<HTMLElement>("[role=option]")].find((o) => o.textContent === name)!;
const click = (el: HTMLElement) => act(async () => el.click());
const LINK = "Link to Marie Curie (person)";

it("holds no link index subscription while nothing is selected, before a selection and after one", async () => {
  await draw();
  await wait(50);
  let before = linkIndexBuilds();
  await createDocument({ type: "person", title: "Pierre" });
  await wait(100);
  expect(linkIndexBuilds()).toEqual(before);

  await select("Marie Curie");
  await until(() => expect(linkIndexBuilds()).not.toEqual(before));
  await select(null);
  await until(() => expect(trigger()).toBeNull());

  before = linkIndexBuilds();
  await createDocument({ type: "person", title: "Irène" });
  await wait(100);
  expect(linkIndexBuilds()).toEqual(before);
});

it("keeps the last selection while open, when opening clears the live one", async () => {
  await draw();
  await select("Marie Curie");
  await click(trigger()!);
  await until(() => expect(options()).toContain(LINK));
  await select(null);
  await wait(500); // past the linger a lost selection is given
  expect(options()).toContain(LINK);
  await click(option(LINK));
  await until(async () => expect(((await getDocument("day")) as Document).body).toBe("Lunch with [[Marie Curie]] today"));
  await until(() => expect(trigger()).toBeNull());
});

it("starts on the Link row even when opened before the index is read", async () => {
  // Enough to read that the menu opens first.
  await putDocuments(Array.from({ length: 1500 }, (_, i) => ({ id: `p${i}`, type: "page", title: `Page ${i}` })));
  await draw();
  await select("Marie Curie");
  await act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: ".", ctrlKey: true, cancelable: true })));
  expect(document.querySelector("[role=dialog][aria-label='Selection menu']")).not.toBeNull();
  expect(options()).toEqual([]);
  await until(() => expect(options()).toContain(LINK));
  expect(document.querySelector("[role=option][aria-selected=true]")?.textContent).toBe(LINK);
});

it("starts on the Link row even when the Document it was selected in is slow to be read by itself", async () => {
  // A read of one Document answers long after the read of them all.
  let slow = true;
  db().use({
    stack: "dbcore",
    name: "slow-get",
    create: (down) => ({
      ...down,
      table: (name) => {
        const t = down.table(name);
        const get: typeof t.get = async (req) => {
          const row: unknown = await t.get(req);
          if (slow) await new Promise((r) => setTimeout(r, 300));
          return row;
        };
        return name === "documents" ? { ...t, get } : t;
      },
    }),
  });
  db().close();
  await db().open();
  try {
    await draw();
    await select("Marie Curie");
    await act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: ".", ctrlKey: true, cancelable: true })));
    await until(() => expect(options()).toContain("Probe"));
    expect(options()).toContain(LINK);
    await wait(400);
    expect(document.querySelector("[role=option][aria-selected=true]")?.textContent).toBe(LINK);
  } finally {
    slow = false;
  }
});

it("keeps an Intake's dialog and its Handoff once the menu has closed, and links what it saves", async () => {
  await draw();
  await select("Marie Curie");
  await click(trigger()!);
  await until(() => expect(options()).toContain("Probe"));
  await click(option("Probe"));
  await select(null);
  await wait(500);
  expect(trigger()).toBeNull();
  const dialog = document.querySelector("section[aria-label='Probe dialog']")!;
  expect(dialog.textContent).toContain("Day one / Marie Curie");
  await click(dialog.querySelector("button")!);
  await until(async () => expect(((await getDocument("day")) as Document).body).toBe("Lunch with [[Marie Curie]] today"));
  expect(document.querySelector("section[aria-label='Probe dialog']")).toBeNull();
});

it("keeps an edit saved while the link was being worked out, and says it did not link", async () => {
  const said = vi.spyOn(toast, "error");
  await draw();
  await select("Marie Curie");
  await click(trigger()!);
  await until(() => expect(options()).toContain(LINK));
  // Another device's edit lands right after the menu has read the body.
  const table = documentsTable();
  const get = table.get.bind(table) as (id: string) => Promise<Document | undefined>;
  const spy = vi.spyOn(Object.getPrototypeOf(table) as typeof table, "get").mockImplementationOnce((async (id: string) => {
    const read = await get(id);
    await putDocument({ ...read!, body: "Rain. Lunch with Marie Curie today" });
    return read;
  }) as never);
  await click(option(LINK));
  await until(() => expect(said).toHaveBeenCalledWith("Couldn’t link — the text has just changed. Try again."));
  spy.mockRestore();
  expect(((await getDocument("day")) as Document).body).toBe("Rain. Lunch with Marie Curie today");
});
