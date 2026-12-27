import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { LIFELINE_THEME, loadThemeFonts, registerTheme, resolveTheme, schemeOf, themeById, THEMES, type Theme } from "./themes";
import type { WorkspaceRecord } from "./workspaces";

const test: Theme = { id: "test", name: "Test", light: { background: "white" }, dark: { background: "black" } };

describe("the theme registry", () => {
  it("lists Lifeline's theme, its values left to the kit's CSS", () => {
    expect(THEMES).toEqual([{ id: "lifeline", name: "Lifeline", light: {}, dark: {} }]);
    expect(themeById("lifeline")).toBe(LIFELINE_THEME);
  });

  it("knows nothing by an id it does not list", () => {
    expect(themeById("gone")).toBeUndefined();
    expect(themeById(undefined)).toBeUndefined();
  });

  it("takes another theme, until it is removed", () => {
    const remove = registerTheme(test);
    expect(themeById("test")).toBe(test);
    expect(THEMES).toContain(test);
    remove();
    expect(themeById("test")).toBeUndefined();
  });
});

it("refuses a second theme under a taken id", () => {
  expect(() => registerTheme({ ...test, id: "lifeline" })).toThrow();
});

const ws = (appearance?: WorkspaceRecord["appearance"]) =>
  ({ id: "w", name: "W", modules: [], sort: 0, updatedAt: "", deleted: 0, appearance }) as WorkspaceRecord;

describe("resolveTheme", () => {
  const paper: Theme = { ...test, id: "paper" };
  const ink: Theme = { ...test, id: "ink" };
  const removals: (() => void)[] = [];
  beforeAll(() => removals.push(registerTheme(paper), registerTheme(ink)));
  afterAll(() => removals.forEach((remove) => remove()));

  const page = { moduleId: "culture", appId: "books" };

  it("is Lifeline's everywhere before a choice is made", () => {
    expect(resolveTheme(undefined, page)).toBe(LIFELINE_THEME);
    expect(resolveTheme(ws(), page)).toBe(LIFELINE_THEME);
    expect(resolveTheme(ws({ modules: { money: "ink" } }), page)).toBe(LIFELINE_THEME);
    expect(resolveTheme(ws({ modules: { culture: "ink" } }), {})).toBe(LIFELINE_THEME);
  });

  it("takes the App's choice over the Module's, on the App's own pages", () => {
    const chosen = ws({ modules: { culture: "ink" }, apps: { books: "paper" } });
    expect(resolveTheme(chosen, page)).toBe(paper);
    expect(resolveTheme(chosen, { moduleId: "culture" })).toBe(ink);
  });

  it("takes the Module's for an App that has none", () => {
    expect(resolveTheme(ws({ modules: { culture: "ink" } }), page)).toBe(ink);
  });

  it("lets an App wear Lifeline's inside a themed Module", () => {
    const chosen = ws({ modules: { culture: "ink" }, apps: { books: "lifeline" } });
    expect(resolveTheme(chosen, page)).toBe(LIFELINE_THEME);
  });

  it("serves an App without a Module", () => {
    expect(resolveTheme(ws({ apps: { calendar: "paper" } }), { appId: "calendar" })).toBe(paper);
    expect(resolveTheme(ws(), { appId: "calendar" })).toBe(LIFELINE_THEME);
  });

  it("falls back past an id that no longer names a theme", () => {
    expect(resolveTheme(ws({ modules: { culture: "ink" }, apps: { books: "gone" } }), page)).toBe(ink);
    expect(resolveTheme(ws({ modules: { culture: "gone" }, apps: { books: "gone" } }), page)).toBe(LIFELINE_THEME);
  });
});

describe("schemeOf", () => {
  it("is dark until the Workspace says otherwise", () => {
    expect(schemeOf(undefined)).toBe("dark");
    expect(schemeOf(ws())).toBe("dark");
    expect(schemeOf(ws({ modules: { culture: "ink" } }))).toBe("dark");
  });

  it("is the Workspace's choice", () => {
    expect(schemeOf(ws({ scheme: "light" }))).toBe("light");
    expect(schemeOf(ws({ scheme: "device" }))).toBe("device");
  });
});

describe("a theme's own fonts", () => {
  it("load only when a place wears the theme, and once however often it is worn", async () => {
    const fonts = vi.fn(() => Promise.resolve());
    const lettered: Theme = { ...test, id: "lettered", fonts };
    const remove = registerTheme(lettered);
    try {
      resolveTheme({ appearance: { modules: { culture: "lettered" } } } as WorkspaceRecord, { moduleId: "culture" });
      expect(fonts).not.toHaveBeenCalled();
      await Promise.all([loadThemeFonts(lettered), loadThemeFonts(lettered)]);
      await loadThemeFonts(lettered);
      expect(fonts).toHaveBeenCalledTimes(1);
    } finally {
      remove();
    }
  });

  it("are tried again the next time it is worn when they failed to load", async () => {
    const fonts = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const lettered: Theme = { ...test, id: "retried", fonts };
    await loadThemeFonts(lettered);
    await loadThemeFonts(lettered);
    expect(fonts).toHaveBeenCalledTimes(2);
  });

  it("are none for Lifeline's, whose font is the kit's", async () => {
    expect(LIFELINE_THEME.fonts).toBeUndefined();
    await expect(loadThemeFonts(LIFELINE_THEME)).resolves.toBeUndefined();
  });
});
