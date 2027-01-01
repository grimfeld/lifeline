// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { initApps, type DocumentTypeDef } from "@lifeline/core";
import { Circle } from "lucide-react";
import { handModule, pathsUnder, type ModulePlace } from "./handModule";

// The shared Module shell (ADR 0057): a Module's places on the desk (the
// sidebar) and on a phone (the tabs in the Phone dock), with what a Module may
// add to them — a count beside a place, phone places apart from the desk's, a
// phone place that stands for other paths, and its raw data left out (#963).

const page: DocumentTypeDef = { id: "page", label: "Pages", singular: "Page", titleRule: "name", body: "optional", fields: [], builtIn: true };
initApps([{ id: "a", title: "A", module: "m", types: [page], screens: [], cards: [], commands: [] }]);

let root: Root | null = null;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
});
afterEach(async () => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

const place = (key: string, title: string, rest: Partial<ModulePlace> = {}): ModulePlace => ({ key, title, icon: Circle, page: key, ...rest });

/** Draws the Module's Layout at a path; gives its desk list and its phone tabs. */
async function drawn(opts: Partial<Parameters<typeof handModule>[0]>, path = "/module/m/one") {
  const shell = handModule({ id: "m", title: "M", places: [place("one", "One"), place("two", "Two")], pages: [], ...opts });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() =>
    root!.render(
      <MemoryRouter initialEntries={[path]}>
        <shell.Layout>page</shell.Layout>
      </MemoryRouter>,
    ),
  );
  await wait(50);
  const aside = document.querySelector("aside")!;
  const row = document.querySelector<HTMLElement>("[data-module-tabs]")!;
  const names = (links: Iterable<Element>) => [...links].map((a) => a.textContent!.replace(/\s+/g, " ").trim());
  return {
    aside,
    row,
    desk: names(aside.querySelectorAll("a")),
    tabs: names(row.querySelectorAll("a")),
    current: (root: Element) => names(root.querySelectorAll("a[aria-current=page]")),
  };
}

describe("handModule", () => {
  it("without options: the same places on the desk and as a scrolling row of pills, then the raw data", async () => {
    const d = await drawn({});
    expect(d.desk).toEqual(["One", "Two", "Pages"]);
    expect(d.aside.textContent).toContain("Raw data");
    expect(d.tabs).toEqual(["One", "Two"]);
    expect(d.row.className).toContain("overflow-x-auto");
    expect(d.current(d.aside)).toEqual(["One"]);
    expect(d.current(d.row)).toEqual(["One"]);
  });

  it("marks a nested place current below its path, and any other only on its own", async () => {
    const places = [place("one", "One", { nested: true }), place("two", "Two")];
    expect((await drawn({ places }, "/module/m/one/deeper")).current(document.querySelector("aside")!)).toEqual(["One"]);
    act(() => root?.unmount());
    document.body.innerHTML = "";
    expect((await drawn({ places }, "/module/m/two/deeper")).current(document.querySelector("aside")!)).toEqual([]);
  });

  it("shows a place's count beside its name on the desk and on its tab, within the link's name", async () => {
    const d = await drawn({ places: [place("one", "One", { useCount: () => 12 }), place("two", "Two", { useCount: () => undefined })] });
    expect(d.desk.slice(0, 2)).toEqual(["One 12", "Two"]);
    expect(d.tabs).toEqual(["One 12", "Two"]);
  });

  it("can leave the raw data out of its list of places", async () => {
    const d = await drawn({ rawData: false });
    expect(d.desk).toEqual(["One", "Two"]);
    expect(d.aside.textContent).not.toContain("Raw data");
  });

  it("with phone places, the phone shows only those as equal tabs that don't scroll, and the desk is unchanged", async () => {
    const d = await drawn({ phonePlaces: [place("one", "One"), place("look", "Look up")] });
    expect(d.desk).toEqual(["One", "Two", "Pages"]);
    expect(d.tabs).toEqual(["One", "Look up"]);
    expect(d.row.className).not.toContain("overflow-x-auto");
    const tabs = [...d.row.querySelectorAll("a")];
    for (const t of tabs) expect(t.className).toMatch(/\bmin-h-11\b/);
    for (const t of tabs) expect(t.className).toMatch(/\bflex-1\b/);
  });

  describe("a phone place that stands for other paths", () => {
    const look = place("look", "Look up", { standsFor: (p) => p === "/module/m" || p.startsWith("/module/m/two") });
    const phonePlaces = [place("one", "One"), look];
    it.each([
      ["/module/m/look", ["Look up"]],
      ["/module/m", ["Look up"]],
      ["/module/m/two", ["Look up"]],
      ["/module/m/two/deeper", ["Look up"]],
      ["/module/m/one", ["One"]],
      ["/module/m/three", []],
    ])("at %s, is current as %j", async (path, current) => {
      const d = await drawn({ phonePlaces }, path);
      expect(d.current(d.row)).toEqual(current);
    });
  });

  it("pathsUnder: each path and the paths below it, or one path alone with a trailing $", () => {
    const f = pathsUnder("/module/m/overview", "/app/ledger/", "/module/m$");
    expect(["/module/m/overview", "/module/m/overview/x", "/app/ledger/register", "/module/m"].map(f)).toEqual([true, true, true, true]);
    expect(["/module/m/overviews", "/app/ledgers", "/module/m/spend", "/app"].map(f)).toEqual([false, false, false, false]);
  });
});
