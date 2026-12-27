// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { closePeek, createWorkspace, initApps, LIFELINE_THEME, openPeek, openDb, registerTheme, saveAppTheme, saveModuleTheme, type AppManifest, type Theme } from "@lifeline/core";
import { LIFELINE_THEME_ID, Popover, PopoverAnchor, PopoverContent } from "@lifeline/ui";
import { PeekTheme, PlaceTheme, placeOfPath, ThemeWorkspaceProvider, windowPlace } from "./placeTheme";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const screen = (id: string, path: string) => ({ id, title: id, path, component: () => null });
const app = (id: string, module: string | undefined, screens: ReturnType<typeof screen>[]): AppManifest => ({
  id,
  title: id,
  module,
  types: [],
  screens,
  cards: [],
  commands: [],
});

// A Culture App with a page of its own, a Money App, and the Calendar App, which names no Module.
initApps([
  app("books", "culture", [screen("books.shelf", "books"), screen("books.book", "books/:id")]),
  app("ledger", "money", [screen("ledger.main", "ledger")]),
  app("calendar", undefined, [screen("calendar.events", "events")]),
]);

describe("placeOfPath", () => {
  it("names the App and its Module on an App's own page", () => {
    expect(placeOfPath("/app/books")).toEqual({ moduleId: "culture", appId: "books" });
    expect(placeOfPath("/app/books/b1")).toEqual({ moduleId: "culture", appId: "books" });
    expect(placeOfPath("/app/ledger")).toEqual({ moduleId: "money", appId: "ledger" });
  });

  it("names the App alone on the Calendar App's page: it has no Module", () => {
    expect(placeOfPath("/app/events")).toEqual({ appId: "calendar" });
  });

  it("names the Module alone on a Module's own pages, Knowledge's built from an App's parts included", () => {
    expect(placeOfPath("/module/culture")).toEqual({ moduleId: "culture" });
    expect(placeOfPath("/module/languages/topics/t1")).toEqual({ moduleId: "languages" });
  });

  it("names nothing on Core's pages and Surfaces: they wear Lifeline's", () => {
    for (const path of ["/settings", "/base/book", "/vault/d/x", "/guide/capture", "/calendar", "/map", "/screen/s1", "/hub", "/"])
      expect(placeOfPath(path)).toEqual({});
  });
});

it("names Lifeline's theme alike in the kit, which writes it into data-theme, and in Core", () => {
  expect(LIFELINE_THEME_ID).toBe(LIFELINE_THEME.id);
});

describe("windowPlace", () => {
  it("is the Module of a Module's Window, and nothing for a Surface's", () => {
    expect(windowPlace("culture")).toEqual({ moduleId: "culture" });
    expect(windowPlace("calendar")).toEqual({});
    expect(windowPlace("screens")).toEqual({});
  });
});

const paper: Theme = { id: "paper", name: "Paper", light: { background: "ivory" }, dark: { background: "sepia" } };
const ink: Theme = { id: "ink", name: "Ink", light: { background: "white" }, dark: { background: "navy" } };
// Two themes with fonts of their own: one worn by House, one by nobody.
const lettered: Theme = { id: "lettered", name: "Lettered", light: {}, dark: {}, fonts: vi.fn(() => Promise.resolve()) };
const unworn: Theme = { id: "unworn", name: "Unworn", light: {}, dark: {}, fonts: vi.fn(() => Promise.resolve()) };

describe("PlaceTheme", () => {
  const removals: (() => void)[] = [];
  beforeAll(async () => {
    removals.push(registerTheme(paper), registerTheme(ink), registerTheme(lettered), registerTheme(unworn));
    openDb([], []);
    await createWorkspace("Personal", ["culture", "money"]);
    await saveModuleTheme("culture", "paper");
    await saveAppTheme("calendar", "ink");
    await saveModuleTheme("house", "lettered");
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver;
  });
  afterAll(() => removals.forEach((r) => r()));

  let root: Root | null = null;
  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
  });

  async function render(node: ReactNode): Promise<HTMLElement> {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    // The Workspace is a live query: let it land.
    await act(async () => root!.render(<ThemeWorkspaceProvider>{node}</ThemeWorkspaceProvider>));
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    return host;
  }

  const wears = (el: Element | null) => ({
    theme: el?.closest("[data-theme]")?.getAttribute("data-theme") ?? null,
    background: (el?.closest("[data-theme]") as HTMLElement | null)?.style.getPropertyValue("--background") ?? "",
  });

  /** A Window: its frame in the place's theme, with a popover opened from inside. */
  const Area = ({ name, place }: { name: string; place: Parameters<typeof PlaceTheme>[0]["place"] }) => (
    <PlaceTheme place={place} asChild>
      <section data-area={name}>
        <Popover open>
          <PopoverAnchor />
          <PopoverContent data-opened={name}>opened from {name}</PopoverContent>
        </Popover>
      </section>
    </PlaceTheme>
  );
  const area = (name: string) => document.querySelector(`[data-area=${name}]`);
  const opened = (name: string) => document.querySelector(`[data-opened=${name}]`);

  it("dresses a themed Module's Window and what it opens in its theme, dark until the Workspace chooses", async () => {
    await render(<Area name="culture" place={windowPlace("culture")} />);
    expect(wears(area("culture"))).toEqual({ theme: "paper", background: "sepia" });
    expect(area("culture")!.classList.contains("dark")).toBe(true);
    expect(wears(opened("culture"))).toEqual({ theme: "paper", background: "sepia" });
  });

  it("keeps two Windows side by side in their own themes, and the Hub around them in none", async () => {
    await render(
      <div data-hub="">
        <Area name="culture" place={windowPlace("culture")} />
        <Area name="money" place={windowPlace("money")} />
      </div>,
    );
    expect(wears(area("culture")).theme).toBe("paper");
    expect(wears(opened("culture")).theme).toBe("paper");
    expect(wears(area("money"))).toEqual({ theme: "lifeline", background: "" });
    expect(wears(opened("money"))).toEqual({ theme: "lifeline", background: "" });
    expect(document.querySelector("[data-hub]")!.closest("[data-theme]")).toBeNull();
  });

  it("puts an App's own page in the App's choice, else its Module's; the Calendar App's in its own", async () => {
    await render(
      <>
        <Area name="books" place={placeOfPath("/app/books")} />
        <Area name="events" place={placeOfPath("/app/events")} />
        <Area name="ledger" place={placeOfPath("/app/ledger")} />
      </>,
    );
    expect(wears(area("books")).theme).toBe("paper");
    expect(wears(area("events")).theme).toBe("ink");
    expect(wears(opened("events")).theme).toBe("ink");
    expect(wears(area("ledger")).theme).toBe("lifeline");
  });

  it("loads a theme's own fonts once a place wears it, once for every place, and never a theme nobody wears", async () => {
    await render(
      <>
        <Area name="house" place={windowPlace("house")} />
        <Area name="house-page" place={placeOfPath("/module/house")} />
      </>,
    );
    expect(wears(area("house")).theme).toBe("lettered");
    expect(lettered.fonts).toHaveBeenCalledTimes(1);
    expect(unworn.fonts).not.toHaveBeenCalled();
  });

  it("dresses a Window opened later in its theme from its first render", async () => {
    let show: (on: boolean) => void = () => {};
    function Later() {
      const [on, setOn] = useState(false);
      show = setOn;
      return on ? <Area name="culture" place={windowPlace("culture")} /> : null;
    }
    await render(<Later />);
    // No wait: the Workspace is read once, above every place, so the new one has it at once.
    act(() => show(true));
    expect(wears(area("culture")).theme).toBe("paper");
  });

  it("leaves Core's full-screen pages in Lifeline's", async () => {
    await render(<Area name="settings" place={placeOfPath("/settings")} />);
    expect(wears(area("settings")).theme).toBe("lifeline");
  });

  describe("the Peek", () => {
    /** The app: a Module's Window and the Hub, each with a way to peek, and the Peek drawn once beside them. */
    const app = (
      <>
        <PlaceTheme place={windowPlace("culture")} asChild>
          <section>
            <button type="button" data-peek-from="culture" onClick={() => openPeek("d1")} />
          </section>
        </PlaceTheme>
        <button type="button" data-peek-from="hub" onClick={() => openPeek("d1")} />
        <PeekTheme>
          <Popover open>
            <PopoverAnchor />
            <PopoverContent data-opened="peek">the Peek</PopoverContent>
          </Popover>
        </PeekTheme>
      </>
    );
    const peekFrom = (name: string) => act(() => document.querySelector<HTMLElement>(`[data-peek-from=${name}]`)!.click());
    afterEach(() => closePeek());

    it("wears the theme of the Window it was opened from", async () => {
      await render(app);
      peekFrom("culture");
      expect(wears(opened("peek"))).toEqual({ theme: "paper", background: "sepia" });
    });

    it("takes the new place's theme when the same document is peeked again from elsewhere while open", async () => {
      await render(app);
      peekFrom("culture");
      expect(wears(opened("peek")).theme).toBe("paper");
      peekFrom("hub");
      expect(wears(opened("peek"))).toEqual({ theme: "lifeline", background: "" });
    });

    it("wears Lifeline's when opened from the Hub", async () => {
      await render(app);
      peekFrom("culture");
      act(() => closePeek());
      peekFrom("hub");
      expect(wears(opened("peek"))).toEqual({ theme: "lifeline", background: "" });
    });
  });
});
