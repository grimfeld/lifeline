// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { closePeek, createWorkspace, currentWorkspace, initApps, LIFELINE_THEME, openPeek, openDb, registerTheme, saveAppTheme, saveModuleTheme, saveScheme, saveWorkspace, type AppManifest, type Theme } from "@lifeline/core";
import { LIFELINE_THEME_ID, Popover, PopoverAnchor, PopoverContent } from "@lifeline/ui";
import { OpenerTheme, PeekTheme, PlaceTheme, placeOfPath, ThemeWorkspaceProvider, windowPlace } from "./placeTheme";
import { rememberedScheme, rememberScheme } from "./pageScheme";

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

  it("names nothing on Events, the Calendar App's screen: it is a place of the Calendar Surface (ADR 0152)", () => {
    expect(placeOfPath("/calendar/events")).toEqual({});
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

  it("puts an App's own page in the App's choice, else its Module's; Events, a Calendar place, in the Calendar's", async () => {
    await render(
      <>
        <Area name="books" place={placeOfPath("/app/books")} />
        <Area name="events" place={placeOfPath("/calendar/events")} />
        <Area name="ledger" place={placeOfPath("/app/ledger")} />
      </>,
    );
    expect(wears(area("books")).theme).toBe("paper");
    // The Calendar App chose Ink, but Events stands in the Calendar Surface's Window, which wears Lifeline's.
    expect(wears(area("events")).theme).toBe("lifeline");
    expect(wears(opened("events")).theme).toBe("lifeline");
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

  describe("the page's light or dark (#850)", () => {
    // The device's own setting, which a test switches as a person would.
    let deviceDark = true;
    const listeners = new Set<() => void>();
    const setDevice = (dark: boolean) => {
      deviceDark = dark;
      act(() => listeners.forEach((l) => l()));
    };
    beforeAll(() => {
      window.matchMedia = ((query: string) => ({
        get matches() {
          return query.includes("dark") ? deviceDark : false;
        },
        media: query,
        addEventListener: (_: string, l: () => void) => listeners.add(l),
        removeEventListener: (_: string, l: () => void) => listeners.delete(l),
      })) as unknown as typeof window.matchMedia;
    });
    beforeEach(() => {
      document.documentElement.className = "dark";
      document.head.innerHTML = `<meta name="theme-color" content="#18181b" />`;
      deviceDark = true;
      localStorage.clear();
    });
    afterEach(async () => {
      // Back to a Workspace that never chose.
      const ws = (await currentWorkspace())!;
      const { scheme: _dropped, ...rest } = ws.appearance ?? {};
      await saveWorkspace({ ...ws, appearance: rest });
    });

    const pageRoot = () => document.documentElement.className;
    let root_: Root | null = null;
    const colour = () => document.querySelector('meta[name="theme-color"]')?.getAttribute("content");
    const settle = () => act(async () => new Promise((r) => setTimeout(r, 20)));

    it("is dark on the page root, the theme colour and every place while the Workspace never chose", async () => {
      await render(<Area name="culture" place={windowPlace("culture")} />);
      expect(pageRoot()).toBe("dark");
      expect(colour()).toBe("#18181b");
      expect(area("culture")!.classList.contains("dark")).toBe(true);
    });

    it("puts the Workspace's light on the page root, the theme colour and every place at once, and remembers it on the device", async () => {
      await render(<Area name="money" place={windowPlace("money")} />);
      await act(async () => saveScheme("light"));
      await settle();
      expect(pageRoot()).toBe("light");
      expect(colour()).toBe("#ffffff");
      expect(area("money")!.classList.contains("light")).toBe(true);
      expect(opened("money")!.closest(".light, .dark")!.classList.contains("light")).toBe(true);
      expect(rememberedScheme("")).toBe("light");
    });

    it("follows the device while open for Match my device, and remembers the choice rather than what it showed", async () => {
      await saveScheme("device");
      await render(<Area name="money" place={windowPlace("money")} />);
      expect(pageRoot()).toBe("dark");
      setDevice(false);
      expect(pageRoot()).toBe("light");
      expect(area("money")!.classList.contains("light")).toBe(true);
      setDevice(true);
      expect(pageRoot()).toBe("dark");
      expect(rememberedScheme("")).toBe("device");
    });

    it("wears the device's remembered light while the Workspace loads, not dark", async () => {
      await saveScheme("light");
      rememberScheme("", "light");
      document.documentElement.className = "light";
      const host = document.body.appendChild(document.createElement("div"));
      // The first render, before the Workspace's query answers.
      act(() => {
        root_ = createRoot(host);
        root_.render(
          <ThemeWorkspaceProvider>
            <Area name="money" place={windowPlace("money")} />
          </ThemeWorkspaceProvider>,
        );
      });
      expect(area("money")!.classList.contains("light")).toBe(true);
      expect(pageRoot()).toBe("light");
      await settle();
      expect(area("money")!.classList.contains("light")).toBe(true);
      act(() => root_!.unmount());
      root_ = null;
    });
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

  // What the app draws once for every page (the private folder's dialogs, the offer on a
  // link with no page, the Selection menu) belongs to the page it is opened from (#885).
  describe("what is drawn once for the whole app", () => {
    const app = (
      <>
        <PlaceTheme place={windowPlace("culture")} asChild>
          <section>
            <button type="button" data-from="culture" />
          </section>
        </PlaceTheme>
        <button type="button" data-from="hub" />
        <OpenerTheme>
          <Popover open>
            <PopoverAnchor />
            <PopoverContent data-opened="once">
              <button type="button" data-from="itself" />
            </PopoverContent>
          </Popover>
        </OpenerTheme>
      </>
    );
    const press = (name: string) => act(() => document.querySelector<HTMLElement>(`[data-from=${name}]`)!.click());

    it("wears the theme of the Window last pressed, keeps it while used, and Lifeline's from the Hub", async () => {
      await render(app);
      expect(wears(opened("once")).theme).toBe("lifeline");
      press("culture");
      expect(wears(opened("once"))).toEqual({ theme: "paper", background: "sepia" });
      press("itself");
      expect(wears(opened("once")).theme).toBe("paper");
      press("hub");
      expect(wears(opened("once"))).toEqual({ theme: "lifeline", background: "" });
    });
  });
});
