// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { initApps, lockPrivate, putDocument, setPrivatePassword, type DocumentTypeDef } from "@lifeline/core";
import { Command, CommandList } from "@lifeline/ui";
import { MemoryRouter } from "react-router";
import { CommandPalette } from "./CommandPalette";
import { PalettePages } from "./PalettePages";

/** The palette's page search (#899), over the real store: what it lists, what it opens, and what it says when nothing matches. */

const type = (id: string): DocumentTypeDef => ({ id, label: id, titleRule: "name", body: "required", fields: [], builtIn: true, linkable: true });
initApps([{ id: "a", title: "A", types: [type("daily"), type("page")], screens: [], cards: [], commands: [] }]);

let root: Root | null = null;
let opened: string[] = [];

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = () => {};
});

beforeEach(async () => {
  opened = [];
  await putDocument({ id: "day", type: "daily", title: "2026-03-14", folder: "Journal/2026/03", body: "Walked to the lighthouse at dawn with Ana." });
  await putDocument({ id: "secret", type: "page", title: "Diary", folder: "Private", body: "The lighthouse keeper's letter." });
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const wait = (ms = 60) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

async function draw(query: string) {
  root ??= createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root!.render(
      <Command>
        <CommandList>
          <PalettePages query={query} onOpen={(href) => opened.push(href)} />
        </CommandList>
      </Command>,
    ),
  );
  await wait();
}

const options = () => Array.from(document.querySelectorAll('[role="option"]:not([aria-disabled="true"])'));

it("lists the Days whose words match, with the words around the match, and opens the one picked", async () => {
  await draw("dawn");
  expect(document.body.textContent).toContain("Pages");
  const [row] = options();
  expect(row?.textContent).toContain("lighthouse at dawn with Ana");
  await act(async () => (row as HTMLElement).click());
  // The Day's own page (a type with no route of its own opens in the Vault).
  expect(opened).toEqual(["/vault/d/day"]);
});

it("waits for three letters", async () => {
  await draw("da");
  expect(document.body.textContent).toBe("");
  await draw("daw");
  expect(options()).toHaveLength(1);
});

it("says nothing was found in your pages when nothing matches", async () => {
  await draw("zebra");
  expect(options()).toHaveLength(0);
  expect(document.body.textContent).toContain("Nothing found in your pages.");
});

it("never lists a page behind the Private lock while it is locked", async () => {
  await setPrivatePassword("pw");
  await lockPrivate();
  await draw("lighthouse");
  expect(options().map((o) => o.textContent).join(" ")).not.toContain("keeper");
  expect(options()).toHaveLength(1);
});

it("never says there are no results while the pages are still being read", async () => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root!.render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    ),
  );
  await act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })));
  await wait();
  const input = document.querySelector<HTMLInputElement>('[data-slot="command-input"]')!;
  const said: string[] = [];
  const watch = new MutationObserver(() => said.push(document.querySelector('[data-slot="command-empty"]')?.textContent ?? ""));
  watch.observe(document.body, { childList: true, subtree: true });
  const type = async (text: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await wait();
  };
  await type("zq");
  expect(said.at(-1)).toBe("No results.");
  // From an empty query, so that the message would have to be drawn anew.
  await type("");
  said.length = 0;
  await type("zqxzqx");
  watch.disconnect();
  expect(document.body.textContent).toContain("Nothing found in your pages.");
  expect(said).not.toContain("No results.");
});
