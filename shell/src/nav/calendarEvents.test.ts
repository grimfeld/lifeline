import { beforeAll, describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
import { initApps, resolveBar, type AppManifest } from "@lifeline/core";
import { placeTitle } from "./placeTitle";

/**
 * Events is a place of the Calendar's at its own address (ADR 0152): a Phone
 * bar slot pointed at it goes there, so it is marked current there, and the
 * browser tab names it.
 */
beforeAll(async () => {
  const { window } = new JSDOM("<!doctype html>", { url: "http://localhost/" });
  for (const name of ["window", "document", "navigator", "HTMLElement", "Element"] as const) vi.stubGlobal(name, name === "window" ? window : window[name]);
  const { calendarApp } = (await import("@lifeline/app-calendar")) as { calendarApp: AppManifest };
  initApps([calendarApp]);
}, 180_000);

describe("the Calendar App's Events", () => {
  it("is where a Phone bar slot pointed at it goes", () => {
    const [slot] = resolveBar([{ kind: "appScreen", id: "calendar.events" }], [], []);
    expect(slot?.path).toBe("/calendar/events");
  });

  it("names the browser tab Events at its address", () => {
    expect(placeTitle("/calendar/events")).toBe("Events");
  });
});
