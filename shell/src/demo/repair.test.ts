import { JSDOM } from "jsdom";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { initApps, MODULES, newId, registeredApps, builtinTypes, routeTarget, screenRoute } from "@lifeline/core";
import { idsIn, placeInstead } from "./repair";

// The registry as the browser loads it, a DOM first (as guide.test.ts does).
beforeAll(async () => {
  const { window } = new JSDOM("<!doctype html>", { url: "http://localhost/" });
  for (const name of ["window", "document", "navigator", "HTMLElement", "Element"] as const) vi.stubGlobal(name, name === "window" ? window : window[name]);
  initApps((await import("../apps")).APPS);
}, 180_000);

const ERASED = "3bmga4udyijwdma";

describe("idsIn", () => {
  it("finds the records an address names in its path, not in its search", () => {
    expect(idsIn(`/screen/${ERASED}`)).toEqual([ERASED]);
    expect(idsIn(`/app/cinema/works/${newId()}?tab=parts`)).toHaveLength(1);
    expect(idsIn(`/map?focus=${ERASED}`)).toEqual([]);
  });

  it("takes no fixed part of an address for a record", () => {
    const routes = [...registeredApps().flatMap((a) => a.screens.map(screenRoute)), ...MODULES.map((m) => `/module/${m.id}`), ...builtinTypes().map((t) => `/base/${t.id}`)];
    expect(routes.length).toBeGreaterThan(50);
    expect(routes.flatMap(idsIn)).toEqual([]);
  });
});

describe("placeInstead", () => {
  it("leads an erased Screen to the Workspace's first, or to the Screens when it has none", () => {
    expect(placeInstead(`/screen/${ERASED}`, "demohomescreen1")).toBe("/screen/demohomescreen1");
    expect(placeInstead(`/screen/${ERASED}`, undefined)).toBe("/screens");
  });

  it("leads any other erased record to the front page of where it was", () => {
    expect(placeInstead(`/app/cinema/works/${ERASED}?tab=parts`, "home")).toBe("/module/culture");
    expect(placeInstead(`/vault/d/${ERASED}`, "home")).toBe("/vault");
    expect(placeInstead(`/base/${ERASED}?view=all`, "home")).toBe("/base");
    expect(placeInstead(`/nowhere/${ERASED}`, "home")).toBe("/calendar");
  });

  it("keeps a Window's place in that Window, for every App screen about one record", () => {
    for (const s of registeredApps().flatMap((a) => a.screens.filter((s) => s.path.endsWith("/:id")))) {
      const route = screenRoute(s).replace(":id", ERASED);
      const from = routeTarget(route);
      if (from.kind === "window") expect(routeTarget(placeInstead(route, "home")), route).toEqual(from);
    }
  });
});
