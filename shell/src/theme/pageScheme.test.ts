// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setCurrentWorkspace } from "@lifeline/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { rememberScheme, rememberedScheme, wearPageScheme } from "./pageScheme";

// The page's own light or dark (#850): worn on `<html>` and in the browser's
// theme colour, and remembered on this device per Workspace for the first
// paint, which `public/scheme.js` makes before the app loads.

const SCRIPT = readFileSync(join(import.meta.dirname, "../../public/scheme.js"), "utf8");
const INDEX = readFileSync(join(import.meta.dirname, "../../index.html"), "utf8");

let deviceDark = true;

beforeEach(() => {
  // Core keeps the current Workspace in memory too: back to none before storage is cleared.
  setCurrentWorkspace("");
  localStorage.clear();
  deviceDark = true;
  window.matchMedia = ((query: string) => ({ matches: query.includes("dark") ? deviceDark : false, media: query })) as unknown as typeof window.matchMedia;
  freshPage();
});
afterEach(() => localStorage.clear());

const page = () => ({
  root: document.documentElement.className,
  colour: document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
});

/** index.html's page root and theme colour, as the browser parses them. */
function freshPage() {
  document.documentElement.className = "dark";
  document.head.innerHTML = `<meta name="theme-color" content="#18181b" />`;
}

/** Open the page: the first-paint script runs, as the browser runs it, before the app. */
const firstPaint = () => {
  freshPage();
  new Function(SCRIPT)();
};

describe("wearPageScheme", () => {
  it("puts light on the page root and a light theme colour", () => {
    wearPageScheme("light");
    expect(page()).toEqual({ root: "light", colour: "#ffffff" });
  });

  it("keeps dark as today: the dark class and today's theme colour", () => {
    wearPageScheme("light");
    wearPageScheme("dark");
    expect(page()).toEqual({ root: "dark", colour: "#18181b" });
  });
});

describe("the remembered choice", () => {
  it("is per Workspace, under a key starting with lifeline, so resetting the Demo clears it", () => {
    rememberScheme("w1", "light");
    rememberScheme("w2", "device");
    expect(rememberedScheme("w1")).toBe("light");
    expect(rememberedScheme("w2")).toBe("device");
    expect(rememberedScheme("w3")).toBeUndefined();
    expect(Object.keys(localStorage).every((k) => k.startsWith("lifeline"))).toBe(true);
  });

  it("names the Workspace a device opens before it ever chose one, apart from the others", () => {
    rememberScheme("", "light");
    expect(rememberedScheme("")).toBe("light");
    expect(rememberedScheme("w1")).toBeUndefined();
  });

  it("ignores what it doesn't know", () => {
    localStorage.setItem("lifeline:scheme:w1", "sepia");
    expect(rememberedScheme("w1")).toBeUndefined();
  });
});

describe("the first paint (public/scheme.js)", () => {
  it("is a file loaded in the head before the app, since the security policy blocks a script written in the page", () => {
    const head = INDEX.slice(0, INDEX.indexOf("</head>"));
    expect(head).toMatch(/<script src="\/scheme\.js"><\/script>/);
    // After the theme colour, which it sets.
    expect(head.indexOf("/scheme.js")).toBeGreaterThan(head.indexOf('name="theme-color"'));
    expect(INDEX).not.toMatch(/<script>(?!<\/script>)/);
  });

  it("opens in the light the device last showed for the current Workspace", () => {
    setCurrentWorkspace("w1");
    rememberScheme("w1", "light");
    firstPaint();
    expect(page()).toEqual({ root: "light", colour: "#ffffff" });
  });

  it("opens the Workspace a device never switched to in its remembered light", () => {
    rememberScheme("", "light");
    firstPaint();
    expect(page().root).toBe("light");
  });

  it("follows the device for Match my device", () => {
    setCurrentWorkspace("w1");
    rememberScheme("w1", "device");
    deviceDark = false;
    firstPaint();
    expect(page().root).toBe("light");
    deviceDark = true;
    firstPaint();
    expect(page()).toEqual({ root: "dark", colour: "#18181b" });
  });

  it("stays dark for a Workspace this device has never shown, and for another Workspace's choice", () => {
    rememberScheme("w2", "light");
    setCurrentWorkspace("w1");
    firstPaint();
    expect(page()).toEqual({ root: "dark", colour: "#18181b" });
  });

  it("stays dark when storage can't be read", () => {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new DOMException("denied", "SecurityError");
    };
    try {
      expect(firstPaint).not.toThrow();
    } finally {
      Storage.prototype.getItem = get;
    }
    expect(page().root).toBe("dark");
  });
});
