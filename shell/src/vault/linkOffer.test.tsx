// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { allDocuments, allDocumentTypes, buildLinkIndex, closePeek, documentsOf, documentsTable, initApps, peekStack, putDocument, saveDocumentType, type Document, type DocumentTypeDef, type IntakeDialogProps } from "@lifeline/core";
import { LinkOfferHost, MarkdownView, useOpenLinkRef } from "@lifeline/editor";

/** Opening a link with no page offers what to make of it (#907), as the shell mounts the offer. */

const type = (id: string, more: Partial<DocumentTypeDef> = {}): DocumentTypeDef => ({ id, label: id, titleRule: "name", body: "optional", fields: [], builtIn: true, linkable: true, ...more });

/** A Person's Intake as Contacts' is: it makes the Person when it saves, by the name it was handed or the one typed over it. */
function PersonDialog({ handoff, onOpenChange, onSaved }: IntakeDialogProps) {
  const save = (title: string) => void putDocument({ type: "person", title, aliases: [] } as Partial<Document> as Document).then((d) => (onSaved?.(d.id), onOpenChange(false)));
  return (
    <section aria-label="Add a person">
      <span data-name>{handoff.text}</span>
      <button onClick={() => save(handoff.text)}>Add</button>
      <button onClick={() => save("Marie Curie")}>Add as Marie Curie</button>
    </section>
  );
}

initApps([
  {
    id: "a",
    title: "A",
    types: [
      type("thought", { label: "Thoughts" }),
      type("person", { label: "People", singular: "Person", fields: [{ key: "aliases", label: "Aliases", kind: "list" }] }),
      type("place", { label: "Places", createNamed: (name) => putDocument({ type: "place", title: name }) }),
    ],
    screens: [],
    cards: [],
    commands: [],
    intakes: [{ id: "person", title: "Person", dialog: PersonDialog, links: true }],
  },
]);

let root: Root | null = null;
beforeAll(async () => {
  // A type of the user's own, as the type manager saves one.
  await saveDocumentType({ typeId: "recipe", label: "Recipes", icon: "", folder: "", fields: [], linkable: true, order: 50 });
  await vi.waitFor(() => expect(allDocumentTypes().some((t) => t.id === "recipe")).toBe(true));
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = () => {};
});
beforeEach(async () => {
  await documentsTable().clear();
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const until = (check: () => void | Promise<void>) => vi.waitFor(async () => (await wait(5), await check()));
/** The offer: the dialog titled "Make …". */
const offer = () => [...document.querySelectorAll<HTMLElement>("[role=dialog]")].find((d) => document.getElementById(d.getAttribute("aria-labelledby") ?? "")?.textContent?.startsWith("Make")) ?? null;
const choices = () => [...(offer()?.querySelectorAll<HTMLElement>("[role=option]") ?? [])].map((o) => o.textContent?.trim());
const titles = async (type: string) => (await documentsOf(type)).map((d) => d.title);

/** A link to "Léa Martin", which names nothing, and the offer as the shell mounts it. */
async function follow() {
  function Follow() {
    const open = useOpenLinkRef(buildLinkIndex([], []));
    return <button onClick={() => open({ kind: "unresolved", name: "Léa Martin" }, "Léa Martin")}>Follow</button>;
  }
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() =>
    root!.render(
      <MemoryRouter>
        <Follow />
        <LinkOfferHost />
      </MemoryRouter>,
    ),
  );
  const link = [...document.querySelectorAll("button")].find((b) => b.textContent === "Follow")!;
  link.focus();
  act(() => link.click());
  await until(() => expect(offer()).not.toBeNull());
}
const pick = (name: string) => act(() => [...offer()!.querySelectorAll<HTMLElement>("[role=option]")].find((o) => o.textContent?.trim().startsWith(name))!.click());

it("offers Thought first, then Person, Place and the user's own types, and makes nothing until one is picked", async () => {
  await follow();
  expect(offer()!.textContent).toContain("Léa Martin");
  expect(choices().map((c) => c?.replace(/↵$/, ""))).toEqual(["Thought", "Person", "Place", "Recipe"]);
  await wait(30);
  expect(await allDocuments()).toEqual([]);
});

it("focuses the list of choices, named, its first choice the active one, so a screen reader says what Enter picks", async () => {
  await follow();
  await until(() => expect(document.activeElement?.getAttribute("role")).toBe("listbox"));
  const list = document.activeElement!;
  expect(list.getAttribute("aria-label")).toBe("What to make");
  expect((list as HTMLElement).tabIndex, "in the Tab order, so Tab comes back to it").toBe(0);
  await until(() => {
    const active = document.getElementById(list.getAttribute("aria-activedescendant") ?? "");
    expect(active?.getAttribute("role")).toBe("option");
    expect(active?.textContent).toMatch(/^Thought/);
  });
});

it("Enter makes a Thought titled by the link's words", async () => {
  await follow();
  await until(() => expect(document.activeElement?.getAttribute("role")).toBe("listbox"));
  act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
  await until(async () => expect(await titles("thought")).toEqual(["Léa Martin"]));
  expect(offer()).toBeNull();
});

it("makes a Place through its App, and one of the user's own types, titled by the words", async () => {
  await follow();
  await pick("Place");
  await until(async () => expect(await titles("place")).toEqual(["Léa Martin"]));
  act(() => root!.unmount());
  // Now the link leads to the Place: from a page with none again, a type of the user's own.
  await documentsTable().clear();
  await follow();
  await pick("Recipe");
  await until(async () => expect(await titles("recipe")).toEqual(["Léa Martin"]));
});

it("makes a Person through its App's Intake, handed the words, and nothing before it saves", async () => {
  await follow();
  await pick("Person");
  await until(() => expect(document.querySelector("[aria-label='Add a person'] [data-name]")?.textContent).toBe("Léa Martin"));
  expect(offer()).toBeNull();
  expect(await allDocuments()).toEqual([]);
  act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Add")!.click());
  await until(async () => expect(await titles("person")).toEqual(["Léa Martin"]));
});

it("a Person saved under another name takes the link's words as an alias, so the link leads to it", async () => {
  await follow();
  await pick("Person");
  await until(() => expect(document.querySelector("[aria-label='Add a person']")).not.toBeNull());
  act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Add as Marie Curie")!.click());
  await until(async () => {
    const index = buildLinkIndex(await allDocuments(), allDocumentTypes());
    const made = (await documentsOf("person"))[0];
    expect(index.resolve("Léa Martin")).toMatchObject({ kind: "doc", id: made?.id });
  });
});

/** Reading mode follows a link as the editor does: the index may not have heard of the name yet, the store has. */
it("a link clicked while reading, its page in the store but not yet in the index, opens it and offers nothing", async () => {
  act(() => closePeek());
  const lea = await putDocument({ type: "thought", title: "Léa Martin", body: "" });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() =>
    root!.render(
      <MemoryRouter>
        <MarkdownView body="Lunch with [[Léa Martin]]" index={buildLinkIndex([], allDocumentTypes())} />
        <LinkOfferHost />
      </MemoryRouter>,
    ),
  );
  await until(() => expect(document.querySelector("a.wikilink-unresolved")).not.toBeNull());
  act(() => document.querySelector<HTMLElement>("a.wikilink-unresolved")!.click());
  await until(() => expect(peekStack()).toEqual([lea.id]));
  expect(offer()).toBeNull();
  expect(await allDocuments()).toHaveLength(1);
  act(() => closePeek());
});
