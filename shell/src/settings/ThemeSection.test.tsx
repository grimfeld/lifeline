// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createWorkspace, currentWorkspace, openDb, saveWorkspace, setCurrentWorkspace } from "@lifeline/core";
import { Toaster } from "@lifeline/ui";
import { ThemeSection } from "./ThemeSection";

// Settings' Theme (#850): Dark, Light or Match my device, the Workspace's
// choice, synced; what shows checked is what is saved.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(async () => {
  openDb([], []);
  setCurrentWorkspace((await createWorkspace("Personal", [])).id);
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

let root: Root | null = null;
afterEach(async () => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  const ws = (await currentWorkspace())!;
  await saveWorkspace({ ...ws, appearance: {} });
});

const settle = () => act(async () => new Promise((r) => setTimeout(r, 50)));

async function render(node: React.ReactNode) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(node));
  await settle();
}

const radios = () => [...document.querySelectorAll<HTMLInputElement>("input[type=radio]")];
const choice = (name: string) => radios().find((r) => r.labels?.[0]?.textContent?.startsWith(name))!;
const chosen = () => radios().filter((r) => r.checked).map((r) => r.labels?.[0]?.querySelector("[id]")?.textContent);
const saved = async () => (await currentWorkspace())?.appearance?.scheme;

describe("Settings' Theme", () => {
  it("offers Dark, Light and Match my device, Dark chosen while the Workspace never chose", async () => {
    await render(<ThemeSection />);
    expect(document.querySelector("section h2")?.textContent).toContain("Theme");
    expect(radios().map((r) => r.labels?.[0]?.querySelector("[id]")?.textContent)).toEqual(["Dark", "Light", "Match my device"]);
    expect(chosen()).toEqual(["Dark"]);
  });

  it("names the Workspace the choice belongs to", async () => {
    await render(<ThemeSection />);
    expect(document.querySelector("section")?.textContent).toContain("Personal");
  });

  it("saves the choice in the Workspace", async () => {
    await render(<ThemeSection />);
    await act(async () => choice("Light").click());
    await settle();
    expect(await saved()).toBe("light");
    expect(chosen()).toEqual(["Light"]);
    await act(async () => choice("Match my device").click());
    await settle();
    expect(await saved()).toBe("device");
    expect(chosen()).toEqual(["Match my device"]);
  });

  it("keeps the saved choice when a save fails, and says so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("The disk is full", "QuotaExceededError");
    });
    await render(
      <>
        <ThemeSection />
        <Toaster />
      </>,
    );
    await act(async () => choice("Light").click());
    await settle();
    failing.mockRestore();
    expect(document.querySelector("[data-sonner-toaster]")?.textContent).toContain("couldn't be saved");
    expect(chosen()).toEqual(["Dark"]);
    expect(await saved()).toBeUndefined();
  });
});
