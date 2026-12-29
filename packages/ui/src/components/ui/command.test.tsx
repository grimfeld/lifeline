// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it } from "vitest";
import { act, useDeferredValue, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList } from "./command";

/** What the palette's status says to a screen reader as the search narrows (WCAG 4.1.3). */

let root: Root | null = null;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = () => {};
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

/**
 * Two Commands, and a Pages group: by default a "nothing found" row that every search keeps
 * (disabled, like the palette's Pages one), or the `pages` given instead.
 */
async function draw(search: string, pages?: ReactNode) {
  root ??= createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root!.render(
      <CommandDialog open onOpenChange={() => {}} filter={(value, s) => (value === "none" ? 0.001 : value.includes(s) ? 1 : 0)}>
        <CommandInput value={search} onValueChange={() => {}} />
        <CommandList>
          <CommandGroup heading="Commands">
            <CommandItem value="new note">New note</CommandItem>
            <CommandItem value="new task">New task</CommandItem>
          </CommandGroup>
          <CommandGroup heading="Pages">
            {pages ?? (
              <CommandItem value="none" disabled>
                Nothing found in your pages.
              </CommandItem>
            )}
          </CommandGroup>
        </CommandList>
      </CommandDialog>,
    ),
  );
  await act(() => new Promise<void>((r) => setTimeout(r, 20)));
}

const status = () => document.querySelector('[role="status"]')?.textContent;

it("counts only the results a person can pick, not a disabled 'nothing found' row", async () => {
  await draw("new");
  expect(status()).toBe("2 results");
  await draw("note");
  expect(status()).toBe("1 result");
  await draw("zebra");
  expect(status()).toBe("0 results");
});

it("leaves the 'nothing found' row in the listbox, where a screen reader reaches it", async () => {
  await draw("zebra");
  const row = Array.from(document.querySelectorAll('[role="listbox"] [role="option"]')).find((o) => o.textContent === "Nothing found in your pages.");
  expect(row).toBeTruthy();
  expect(row!.closest('[aria-hidden="true"]')).toBeNull();
});

it("recounts when the rows swap under the same search, a disabled row for a pickable one", async () => {
  await draw("zebra");
  expect(status()).toBe("0 results");
  await draw("zebra", <CommandItem value="zebra page">Zebra page</CommandItem>);
  expect(status()).toBe("1 result");
  await draw("zebra");
  expect(status()).toBe("0 results");
});

/** Renders its rows from a deferred copy of the search, a commit after the input, as PalettePages does. */
function DeferredPages({ search }: { search: string }) {
  const deferred = useDeferredValue(search);
  return deferred === "zebra" ? (
    <CommandItem value="zebra page">Zebra page</CommandItem>
  ) : (
    <CommandItem value="none" disabled>
      Nothing found in your pages.
    </CommandItem>
  );
}

it("recounts when a deferred group swaps its rows a commit after the search", async () => {
  await draw("zeb", <DeferredPages search="zeb" />);
  expect(status()).toBe("0 results");
  await draw("zebra", <DeferredPages search="zebra" />);
  expect(status()).toBe("1 result");
  await draw("zebr", <DeferredPages search="zebr" />);
  expect(status()).toBe("0 results");
});
