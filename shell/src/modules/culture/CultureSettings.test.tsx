// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { createWorkspace, currentWorkspace, initApps, openDb, saveModuleTheme, saveScheme, setCurrentWorkspace } from "@lifeline/core";
import { Toaster } from "@lifeline/ui";
import { PlaceTheme, ThemeWorkspaceProvider } from "../../theme/placeTheme";
import { cultureShell } from "./CultureModule";
import { CultureSettings } from "./CultureSettings";

// Culture's Settings (#849): one choice, Lifeline's theme or Culture's, saved in
// the Workspace's appearance and worn by Culture's place at once.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// No App: Culture's places that are App screens are skipped, Now and Settings stay.
initApps([]);

beforeAll(async () => {
  openDb([], []);
  setCurrentWorkspace((await createWorkspace("Personal", ["culture"])).id);
  window.matchMedia = ((query: string) => ({
    matches: !query.includes("max-width"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = () => {};
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  } as unknown as typeof ResizeObserver;
});

let root: Root | null = null;
beforeEach(async () => {
  await saveModuleTheme("culture", undefined);
  await saveScheme("dark");
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});
afterAll(() => vi.restoreAllMocks());

const settle = () => act(async () => new Promise((r) => setTimeout(r, 50)));

async function render(node: React.ReactNode) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(node));
  await settle();
}

const choice = (name: string) => [...document.querySelectorAll<HTMLInputElement>("input[type=radio]")].find((r) => r.labels?.[0]?.textContent?.includes(name))!;
const chosen = () => [...document.querySelectorAll<HTMLInputElement>("input[type=radio]")].filter((r) => r.checked).map((r) => r.value);
const cultureChoice = async () => (await currentWorkspace())?.appearance?.modules?.culture;

describe("Culture's Settings", () => {
  it("offers Lifeline's theme and Culture's, Lifeline's chosen at first", async () => {
    await render(<CultureSettings />);
    expect(document.querySelector("fieldset legend")?.textContent).toBe("Theme");
    expect(choice("Lifeline's theme")).toBeTruthy();
    expect(choice("Culture's theme")).toBeTruthy();
    expect(document.querySelector("fieldset")?.textContent).toContain("Light or dark, as Lifeline is.");
    expect(chosen()).toEqual(["lifeline"]);
  });

  it("saves Culture's theme in the Workspace when chosen, and drops the choice for Lifeline's", async () => {
    await render(<CultureSettings />);
    await act(async () => choice("Culture's theme").click());
    await settle();
    expect(await cultureChoice()).toBe("culture");
    expect(chosen()).toEqual(["culture"]);
    await act(async () => choice("Lifeline's theme").click());
    await settle();
    expect(await cultureChoice()).toBeUndefined();
    expect(chosen()).toEqual(["lifeline"]);
  });

  it("keeps the saved choice when a save fails, and says so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("The disk is full", "QuotaExceededError");
    });
    await render(
      <>
        <CultureSettings />
        <Toaster />
      </>,
    );
    await act(async () => choice("Culture's theme").click());
    await settle();
    failing.mockRestore();
    expect(document.querySelector("[data-sonner-toaster]")?.textContent).toContain("couldn't be saved");
    expect(chosen()).toEqual(["lifeline"]);
    expect(await cultureChoice()).toBeUndefined();
  });
});

describe("Culture's Settings place", () => {
  it("is the last of Culture's places, above its raw data, and its choice dresses Culture at once", async () => {
    // Culture's own layout and page, in the theme its place wears, as its Window or phone page draws them.
    await render(
      <MemoryRouter initialEntries={["/module/culture/settings"]}>
        <ThemeWorkspaceProvider>
          <PlaceTheme place={{ moduleId: "culture" }}>
            <cultureShell.Layout>
              <CultureSettings />
            </cultureShell.Layout>
          </PlaceTheme>
        </ThemeWorkspaceProvider>
      </MemoryRouter>,
    );
    const nav = document.querySelector("aside nav")!;
    const places = [...nav.querySelectorAll("a")].map((a) => a.textContent?.trim());
    expect(places.slice(0, 2)).toEqual(["Now", "Settings"]);
    expect(nav.querySelector("a[aria-current=page]")?.textContent?.trim()).toBe("Settings");
    const page = document.querySelector("fieldset")!;
    expect(page.closest("[data-theme]")?.getAttribute("data-theme")).toBe("lifeline");
    await act(async () => choice("Culture's theme").click());
    await settle();
    const area = page.closest<HTMLElement>("[data-theme]")!;
    expect(area.getAttribute("data-theme")).toBe("culture");
    expect(area.classList.contains("dark")).toBe(true);
    expect(area.style.getPropertyValue("--background")).toBe("#121316");
    // Culture's theme follows Lifeline's light or dark (#872).
    await act(async () => saveScheme("light"));
    await settle();
    expect(area.classList.contains("light")).toBe(true);
    expect(area.style.getPropertyValue("--background")).toBe("#f4f5f6");
  });
});
