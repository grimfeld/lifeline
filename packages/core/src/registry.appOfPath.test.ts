import { describe, expect, it } from "vitest";
import { appOfPath, initApps, moduleOfPath } from "./registry";
import type { AppManifest, AppScreenDef } from "./manifest";

const screen = (id: string, path: string): AppScreenDef => ({ id, title: id, path, component: () => null });

const app = (id: string, module: string | undefined, screens: AppScreenDef[]): AppManifest => ({
  id,
  title: id,
  module,
  types: [],
  screens,
  cards: [],
  commands: [],
});

// Two Apps whose routes nest: Ledger's page holds Budget's, in another Module.
initApps([
  app("ledger", "money", [screen("ledger.main", "ledger"), screen("ledger.entry", "ledger/:id")]),
  app("budget", "house", [screen("budget.main", "ledger/budget"), screen("budget.line", "ledger/budget/:line/edit")]),
  app("calendar", undefined, [screen("calendar.events", "events")]),
]);

describe("appOfPath", () => {
  it("names the App whose route holds the path, the longest route winning", () => {
    expect(appOfPath("/app/ledger")).toBe("ledger");
    expect(appOfPath("/app/ledger/e1")).toBe("ledger");
    expect(appOfPath("/app/ledger/budget")).toBe("budget");
    expect(appOfPath("/app/ledger/budget/l1/edit")).toBe("budget");
  });

  it("names an App in no Module too", () => {
    expect(appOfPath("/app/events")).toBe("calendar");
  });

  it("names none for a path no route holds, or one that merely starts with a route", () => {
    expect(appOfPath("/settings")).toBeUndefined();
    expect(appOfPath("/app/ledgers")).toBeUndefined();
  });
});

describe("moduleOfPath on nested App routes", () => {
  it("is the Module of the App with the longest route", () => {
    expect(moduleOfPath("/app/ledger/e1")).toBe("money");
    expect(moduleOfPath("/app/ledger/budget")).toBe("house");
    expect(moduleOfPath("/app/events")).toBeUndefined();
  });
});
