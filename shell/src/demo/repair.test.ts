// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  builtinTypes,
  createWorkspace,
  db,
  initApps,
  loadWindowLayout,
  MODULES,
  newDesk,
  newId,
  put,
  registeredApps,
  remove,
  routeTarget,
  saveWindowLayout,
  screenRoute,
  setCurrentWorkspace,
  type UserScreen,
} from "@lifeline/core";
import { lastPlace, rememberPlace } from "../nav/resume";
import { idsIn, placeInstead, repairPlaces } from "./repair";

beforeAll(async () => {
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

describe("repairPlaces", () => {
  let first = "";
  let second = "";
  const screen = (id: string, workspace: string) => put<UserScreen>("screens", { id, name: id, layout: [], sort: 0, workspace });

  beforeEach(async () => {
    localStorage.clear();
    setCurrentWorkspace("");
    history.replaceState(null, "", "/calendar");
    await Promise.all(db().tables.map((t) => t.clear()));
    first = (await createWorkspace("Personal", ["money"])).id;
    second = (await createWorkspace("Work", ["money"])).id;
    await screen("firsthomescreen", first);
    await screen("secondhomescree", second);
  });

  it("leads the address, the last place and the Windows to Home, and leaves the other Windows be", async () => {
    const money = newDesk("money", "/module/money").windows[0]!;
    saveWindowLayout("", { ...newDesk("screens", `/screen/${ERASED}`), windows: [newDesk("screens", `/screen/${ERASED}`).windows[0]!, money] });
    rememberPlace("", `/screen/${ERASED}`);
    history.replaceState({ idx: 3 }, "", `/screen/${ERASED}`);
    await repairPlaces();
    expect(location.pathname).toBe("/screen/firsthomescreen");
    expect(history.state).toEqual({ idx: 3 });
    expect(lastPlace("")).toBe("/screen/firsthomescreen");
    expect(loadWindowLayout("")!.windows.map((w) => w.route)).toEqual(["/screen/firsthomescreen", "/module/money"]);
  });

  it("leads each Workspace's to its own first Screen, and an id that names none to the first Workspace's", async () => {
    setCurrentWorkspace("goneworkspace01");
    for (const id of ["goneworkspace01", second]) rememberPlace(id, `/screen/${ERASED}`);
    await repairPlaces();
    expect(lastPlace("goneworkspace01")).toBe("/screen/firsthomescreen");
    expect(lastPlace(second)).toBe("/screen/secondhomescree");
  });

  it("changes nothing that names a record still there, deleted ones included", async () => {
    await screen("deletedscreen01", first);
    await remove("screens", "deletedscreen01");
    saveWindowLayout("", newDesk("screens", "/screen/firsthomescreen"));
    rememberPlace("", "/screen/deletedscreen01");
    history.replaceState(null, "", "/screen/deletedscreen01?x=1");
    const before = JSON.stringify({ ...localStorage });
    await repairPlaces();
    expect(JSON.stringify({ ...localStorage })).toBe(before);
    expect(location.pathname + location.search).toBe("/screen/deletedscreen01?x=1");
  });
});
