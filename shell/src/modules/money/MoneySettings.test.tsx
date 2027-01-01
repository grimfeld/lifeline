// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { createWorkspace, currentWorkspace, initApps, openDb, saveModuleTheme, setCurrentWorkspace } from "@lifeline/core";
import { Toaster } from "@lifeline/ui";
import { PlaceTheme, ThemeWorkspaceProvider } from "../../theme/placeTheme";
import { MoneySettings } from "./MoneySettings";

// Money's Settings (spec #953): the look Money wears, Lifeline's theme or one of
// its own, saved in the Workspace's appearance and worn by Money's place at once.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

initApps([]);

beforeAll(async () => {
  openDb([], []);
  setCurrentWorkspace((await createWorkspace("Personal", ["money"])).id);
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
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  } as unknown as typeof ResizeObserver;
});

let root: Root | null = null;
beforeEach(async () => {
  await saveModuleTheme("money", undefined);
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const settle = () => act(async () => new Promise((r) => setTimeout(r, 50)));

async function render() {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root!.render(
      <MemoryRouter initialEntries={["/module/money/settings"]}>
        <ThemeWorkspaceProvider>
          <PlaceTheme place={{ moduleId: "money" }}>
            <MoneySettings />
          </PlaceTheme>
        </ThemeWorkspaceProvider>
        <Toaster />
      </MemoryRouter>,
    ),
  );
  await settle();
}

const radios = () => [...document.querySelectorAll<HTMLInputElement>("input[type=radio]")];
const choice = (name: string) => radios().find((r) => r.labels?.[0]?.querySelector("span span")?.textContent === name)!;
const chosen = () => radios().filter((r) => r.checked).map((r) => r.value);
const saved = async () => (await currentWorkspace())?.appearance?.modules?.money;
const worn = () => document.querySelector("fieldset")!.closest("[data-theme]")!.getAttribute("data-theme");

describe("Money's Settings", () => {
  it("offer Lifeline's theme and Pro, Lifeline's chosen at first", async () => {
    await render();
    expect(document.querySelector("h2")?.textContent).toBe("Theme");
    expect(radios().map((r) => r.value)).toEqual(["lifeline", "money-pro", "money-play"]);
    expect(choice("Lifeline's theme")).toBeTruthy();
    expect(choice("Pro")).toBeTruthy();
    expect(chosen()).toEqual(["lifeline"]);
    expect(worn()).toBe("lifeline");
    expect(await saved()).toBeUndefined();
  });

  it("save Pro in the Workspace, worn at once, and drop the choice for Lifeline's", async () => {
    await render();
    await act(async () => choice("Pro").click());
    await settle();
    expect(await saved()).toBe("money-pro");
    expect(chosen()).toEqual(["money-pro"]);
    expect(worn()).toBe("money-pro");
    await act(async () => choice("Lifeline's theme").click());
    await settle();
    expect(await saved()).toBeUndefined();
    expect(worn()).toBe("lifeline");
  });

  it("keep the earlier choice checked when a save fails, and say so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await render();
    const failing = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("The disk is full", "QuotaExceededError");
    });
    await act(async () => choice("Pro").click());
    await settle();
    failing.mockRestore();
    expect(document.querySelector("[data-sonner-toaster]")?.textContent).toContain("couldn't be saved");
    expect(chosen()).toEqual(["lifeline"]);
    expect(await saved()).toBeUndefined();
  });
});
