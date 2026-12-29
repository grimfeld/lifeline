// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { createWorkspace, currentWorkspace, currentWorkspaceId, initApps, openDb, saveModuleTheme, setCurrentWorkspace, setPrivatePassword } from "@lifeline/core";
import { Toaster } from "@lifeline/ui";
import { JournalSettings } from "./JournalSettings";
import { journalOpening } from "./journalOpening";

// The Journal's Settings (spec #903): where it opens, then Types and Templates,
// the Private folder and Unused attachments, each doing what its Command does.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

initApps([]);

beforeAll(async () => {
  openDb([], []);
  setCurrentWorkspace((await createWorkspace("Personal", ["journal"])).id);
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
  localStorage.clear();
  await saveModuleTheme("journal", undefined);
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const settle = () => act(async () => new Promise((r) => setTimeout(r, 50)));

/** Where the router stands, to see where an entry led. */
function Where() {
  const l = useLocation();
  return <output data-testid="where">{l.pathname}</output>;
}

async function render() {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root!.render(
      <MemoryRouter initialEntries={["/module/journal/settings"]}>
        <Routes>
          <Route path="*" element={<JournalSettings />} />
        </Routes>
        <Where />
        <Toaster />
      </MemoryRouter>,
    ),
  );
  await settle();
}

const radios = (name = "journal-opens") => [...document.querySelectorAll<HTMLInputElement>(`input[type=radio][name=${name}]`)];
const choice = (name: string) => [...radios(), ...radios("journal-theme")].find((r) => r.labels?.[0]?.textContent?.includes(name))!;
const chosen = () => radios().filter((r) => r.checked).map((r) => r.labels?.[0]?.querySelector("span span")?.textContent);
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);

describe("the Journal's Settings", () => {
  it("lists where it opens, Types and Templates, the Private folder and Unused attachments, in that order", async () => {
    await render();
    expect([...document.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["Theme", "Open the Journal at", "Types and Templates", "Private folder", "Unused attachments"]);
  });

  const theme = async () => (await currentWorkspace())?.appearance?.modules?.journal;
  const themeChosen = () => radios("journal-theme").filter((r) => r.checked).map((r) => r.value);

  it("offers Lifeline's theme and the Journal's first, Lifeline's chosen at first", async () => {
    await render();
    expect(radios("journal-theme").map((r) => r.labels?.[0]?.querySelector("span span")?.textContent)).toEqual(["Lifeline's theme", "Journal's theme"]);
    expect(themeChosen()).toEqual(["lifeline"]);
  });

  it("saves the Journal's theme in the Workspace when chosen, and drops the choice for Lifeline's", async () => {
    await render();
    await act(async () => choice("Journal's theme").click());
    await settle();
    expect(await theme()).toBe("journal");
    expect(themeChosen()).toEqual(["journal"]);
    await act(async () => choice("Lifeline's theme").click());
    await settle();
    expect(await theme()).toBeUndefined();
    expect(themeChosen()).toEqual(["lifeline"]);
  });

  it("keeps the saved theme when a save fails, and says so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await render();
    const failing = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("The disk is full", "QuotaExceededError");
    });
    await act(async () => choice("Journal's theme").click());
    await settle();
    failing.mockRestore();
    expect(document.querySelector("[data-sonner-toaster]")?.textContent).toContain("The theme couldn't be saved. Try again.");
    expect(themeChosen()).toEqual(["lifeline"]);
    expect(await theme()).toBeUndefined();
  });

  it("opens on today's Day at first, and keeps another choice on this device", async () => {
    await render();
    expect(radios().map((r) => r.labels?.[0]?.querySelector("span span")?.textContent)).toEqual(["Today's Day", "Where I left off", "The month"]);
    expect(chosen()).toEqual(["Today's Day"]);
    await act(async () => choice("The month").click());
    expect(chosen()).toEqual(["The month"]);
    expect(journalOpening(currentWorkspaceId())).toBe("month");
  });

  it("says so when the choice can't be saved, and changes nothing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await render();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The disk is full", "QuotaExceededError");
    });
    await act(async () => choice("Where I left off").click());
    await settle();
    expect(document.querySelector("[data-sonner-toaster]")?.textContent).toContain("couldn't be saved");
    expect(chosen()).toEqual(["Today's Day"]);
    expect(journalOpening(currentWorkspaceId())).toBe("today");
  });

  it("opens the Bases for Types and Templates, as Document types & templates… does", async () => {
    await render();
    await act(async () => button("Document types & templates…")!.click());
    expect(document.querySelector("[data-testid=where]")?.textContent).toBe("/base");
  });

  it("offers to set up the Private folder while there is none, as its Command does", async () => {
    await render();
    expect(button("Set up private notes…")).toBeTruthy();
  });

  it("keeps the keyboard's place when the Private folder is locked: the button is then Unlock", async () => {
    await setPrivatePassword("hunter22");
    await render();
    const lock = button("Lock private notes")!;
    lock.focus();
    await act(async () => lock.click());
    await settle();
    expect(document.activeElement?.textContent?.trim()).toBe("Unlock private notes…");
  });

  it("opens Clean up unused attachments…, as its Command does", async () => {
    await render();
    await act(async () => button("Clean up unused attachments…")!.click());
    await settle();
    expect(document.querySelector("[role=dialog]")).toBeTruthy();
  });
});
