// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import {
  closePeek,
  createWorkspace,
  initApps,
  openDb,
  openPeek,
  registerTheme,
  saveAppTheme,
  saveModuleTheme,
  saveWindowLayout,
  setCurrentWorkspace,
  type AppManifest,
  type Theme,
  type WindowState,
} from "@lifeline/core";
import { PhoneDock, toast, TooltipProvider } from "@lifeline/ui";
import App from "../App";

// The real places wear their theme (ADR 0143): the Hub's Windows, an App's page
// inside its Module's Window, the phone's page with its title bar and dock, and
// the Peek; the Hub, the Phone bar and what belongs to the whole app keep Lifeline's.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** An App's screen: a mark, a way to peek from it, and a control for the phone dock. */
const screen = (appId: string, path: string) => ({
  id: `${appId}.main`,
  title: appId,
  path,
  component: () => (
    <div data-screen={appId}>
      <button type="button" data-peek-from={appId} onClick={() => openPeek(`${appId}-doc`)}>
        Peek
      </button>
      <PhoneDock>
        <button type="button" data-docked={appId}>
          Docked
        </button>
      </PhoneDock>
    </div>
  ),
});
const app = (id: string, module: string | undefined, path: string): AppManifest => ({
  id,
  title: id,
  module,
  types: [],
  screens: [screen(id, path)],
  cards: [],
  commands: [],
});

// Culture wears Paper; its Books App chose Ink, its Films App follows Culture,
// and its Plain App chose Lifeline's back.
initApps([app("books", "culture", "books"), app("films", "culture", "films"), app("plain", "culture", "plain")]);

const paper: Theme = { id: "paper", name: "Paper", light: { background: "ivory" }, dark: { background: "sepia" } };
const ink: Theme = { id: "ink", name: "Ink", light: { background: "white" }, dark: { background: "navy" } };

let phone = false;
let workspaceId = "";
const removals: (() => void)[] = [];

beforeAll(async () => {
  removals.push(registerTheme(paper), registerTheme(ink));
  openDb([], []);
  workspaceId = (await createWorkspace("Personal", ["culture"])).id;
  setCurrentWorkspace(workspaceId);
  await saveModuleTheme("culture", "paper");
  await saveAppTheme("books", "ink");
  await saveAppTheme("plain", "lifeline");
  window.matchMedia = ((query: string) => ({
    matches: query.includes("max-width") ? phone : true,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  // cmdk scrolls its chosen row into view, which jsdom can't.
  Element.prototype.scrollIntoView = () => {};
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  } as unknown as typeof ResizeObserver;
});
afterAll(() => removals.forEach((r) => r()));

let root: Root | null = null;
afterEach(() => {
  act(() => closePeek());
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  localStorage.clear();
});

async function render(at: string) {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <MemoryRouter initialEntries={[at]}>
        <TooltipProvider>
          <App />
        </TooltipProvider>
      </MemoryRouter>,
    ),
  );
  // The Workspace is a live query, and the screens load lazily: let them land.
  await act(async () => new Promise((r) => setTimeout(r, 50)));
}

/** The theme an element wears: its nearest `data-theme`, none outside every scope. */
const theme = (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  return el!.closest("[data-theme]")?.getAttribute("data-theme") ?? null;
};
const $ = (selector: string) => document.querySelector(selector);
const press = (el: Element | null) => act(() => (el as HTMLElement).click());

const box = { x: 0, y: 0, w: 0.5, h: 1 };
const win = (target: string, route: string): WindowState => ({ id: `${target}:1`, target, route, box, mode: "normal" });

describe("on the desk", () => {
  beforeAll(() => {
    phone = false;
  });

  async function desk(...windows: WindowState[]) {
    saveWindowLayout(workspaceId, { windows, remembered: {} });
    await render(windows.at(-1)!.route);
  }

  it("dresses a Module's Window, its bar included, and keeps the Surface's beside it and the Hub in none", async () => {
    await desk(win("screens", "/screens"), win("culture", "/app/films"));
    expect(theme($("[data-window=culture]"))).toBe("paper");
    expect(theme($("[data-window=culture] [data-window-bar]"))).toBe("paper");
    expect(theme($("[data-screen=films]"))).toBe("paper");
    expect(theme($("[data-window=screens]"))).toBe("lifeline");
    expect(theme($("[data-hub-stage]"))).toBeNull();
  });

  it("puts an App's own page in the App's choice inside its Module's Window, Lifeline's included", async () => {
    await desk(win("culture", "/app/books"));
    expect(theme($("[data-window=culture] [data-window-bar]"))).toBe("paper");
    expect(theme($("[data-screen=books]"))).toBe("ink");
    await act(async () => root!.unmount());
    document.body.innerHTML = "";
    await desk(win("culture", "/app/plain"));
    expect(theme($("[data-screen=plain]"))).toBe("lifeline");
  });

  it("opens the Peek in the theme of the Window it was opened from, and Lifeline's from the Hub", async () => {
    await desk(win("screens", "/screens"), win("culture", "/app/films"));
    press($("[data-peek-from=films]"));
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(theme($("[data-slot=sheet-content]"))).toBe("paper");
    act(() => closePeek());
    press($("[data-hub-stage]"));
    act(() => openPeek("hub-doc"));
    expect(theme($("[data-slot=sheet-content]"))).toBe("lifeline");
  });

  it("keeps what belongs to the whole app outside any theme, even opened from a themed Window", async () => {
    await desk(win("culture", "/app/films"));
    const inWindow = $("[data-peek-from=films]") as HTMLElement;
    inWindow.focus();
    act(() => {
      inWindow.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }));
    });
    expect(theme($("[cmdk-root]"))).toBeNull();
    act(() => void toast("Saved"));
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(theme($("[data-sonner-toaster]"))).toBeNull();
  });
});

describe("on a phone", () => {
  beforeAll(() => {
    phone = true;
  });
  afterAll(() => {
    phone = false;
  });

  it("dresses the page, its title bar and its dock rows in the place's theme, and leaves the Phone bar in none", async () => {
    await render("/app/films");
    expect(theme($("[data-screen=films]"))).toBe("paper");
    expect(theme($("header"))).toBe("paper");
    expect(theme($("[data-docked=films]"))).toBe("paper");
    expect(theme($("[data-phone-dock-line]"))).toBe("paper");
    const phoneBar = [...document.querySelectorAll("nav")].find((n) => n.textContent?.includes("Capture"));
    expect(theme(phoneBar)).toBeNull();
  });

  it("puts an App's own page in its own choice", async () => {
    await render("/app/books");
    expect(theme($("[data-screen=books]"))).toBe("ink");
    expect(theme($("header"))).toBe("ink");
    expect(theme($("[data-docked=books]"))).toBe("ink");
  });
});
