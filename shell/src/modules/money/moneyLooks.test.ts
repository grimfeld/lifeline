import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LIFELINE_THEME, themeById, type Theme } from "@lifeline/core";
import { contrast, over, parse, wornTokens, type Rgba } from "@lifeline/ui/src/styles/contrast";
import { MONEY_LOOKS, PRO_THEME } from "./moneyLooks";

// Money's looks (spec #953). Every case below runs over every look in
// `MONEY_LOOKS`, light and dark, so a new look is proved by joining the list.

const css = readFileSync(fileURLToPath(new URL("../../../../packages/ui/src/styles/globals.css", import.meta.url)), "utf8");
const looks = MONEY_LOOKS.map((l) => l.theme).filter((t) => t !== LIFELINE_THEME);
const versions = looks.flatMap((theme) => (["dark", "light"] as const).map((scheme) => [theme.name, scheme, theme] as const));

describe("Money's looks", () => {
  it("are Lifeline's theme first, then Pro, each registered with a light and a dark version that set the same tokens", () => {
    expect(MONEY_LOOKS.map((l) => l.theme.id).slice(0, 2)).toEqual(["lifeline", "money-pro"]);
    for (const theme of looks) {
      expect(themeById(theme.id)).toBe(theme);
      expect(Object.keys(theme.light ?? {}).sort()).toEqual(Object.keys(theme.dark).sort());
      expect(theme.fonts).toBeTypeOf("function");
    }
  });

  it("wear the spec's colours in Pro", () => {
    expect(PRO_THEME.dark).toMatchObject({
      background: "#181c20",
      card: "#1e2328",
      popover: "#1e2328",
      muted: "#282e34",
      accent: "#282e34",
      secondary: "#282e34",
      foreground: "#cdc9be",
      "muted-foreground": "#a1a9a2",
      border: "#313940",
      input: "#727c84",
      primary: "#bfab78",
      ring: "#bfab78",
      "primary-foreground": "#181c20",
      success: "#74c79a",
      destructive: "#e8988a",
      warning: "#d9b25f",
      sidebar: "#121518",
      "sidebar-foreground": "#a9b0a9",
      "sidebar-muted-foreground": "#a9b0a9",
      "sidebar-accent": "#cdc9be",
      "sidebar-accent-foreground": "#181c20",
      pad: "#121518",
      "pad-foreground": "#cdc9be",
      "pad-key": "#282e34",
      "pad-button": "#bfab78",
      "pad-button-foreground": "#181c20",
    });
    expect(PRO_THEME.light).toMatchObject({
      background: "#f4f1e8",
      card: "#faf8f2",
      popover: "#faf8f2",
      muted: "#ebe6d5",
      accent: "#ebe6d5",
      secondary: "#ebe6d5",
      foreground: "#2a3630",
      "muted-foreground": "#55625a",
      border: "#cfd3c8",
      input: "#7d8a81",
      primary: "#1f5c43",
      ring: "#1f5c43",
      "primary-foreground": "#faf8f2",
      success: "#1f5c43",
      destructive: "#a3271a",
      warning: "#7a5200",
      sidebar: "#1f5c43",
      "sidebar-foreground": "#d9e6db",
      "sidebar-muted-foreground": "#d9e6db",
      "sidebar-accent": "#f4f1e8",
      "sidebar-accent-foreground": "#2a3630",
      pad: "#1f5c43",
      "pad-foreground": "#f4f1e8",
      "pad-key": "#2d6b51",
      "pad-button": "#f4f1e8",
      "pad-button-foreground": "#1f5c43",
    });
  });

  it("set Pro's text in Inter, titles in IBM Plex Serif 600, amounts in IBM Plex Mono, corners and Cards at 2px", () => {
    for (const version of [PRO_THEME.dark, PRO_THEME.light!]) {
      expect(version["font-sans"]).toMatch(/^'Inter Variable', .*sans-serif$/);
      expect(version["font-heading"]).toMatch(/^'IBM Plex Serif', .*serif$/);
      expect(version["font-amount"]).toMatch(/^'IBM Plex Mono', .*monospace$/);
      expect(version["title-weight"]).toBe("600");
      expect([version.radius, version["radius-card"]]).toEqual(["0.125rem", "2px"]);
    }
  });

  it("leave an Allowance ready to take an amount the main button's colours", () => {
    for (const theme of looks) for (const version of [theme.dark, theme.light!]) for (const name of ["ready", "ready-foreground"]) expect(version).not.toHaveProperty(name);
  });
});

/** What a token is worth where it is worn: a `var()` followed to its colour. */
function worn(theme: Theme, scheme: "light" | "dark") {
  const tokens = wornTokens(css, scheme, theme[scheme]);
  const value = (name: string): string => tokens[name]!.replace(/var\(--([\w-]+)\)/g, (_, of: string) => value(of));
  return { value, colour: (name: string) => parse(value(name)), share: (name: string) => parseFloat(value(name)) / 100 };
}

describe.each(versions)("%s in %s", (_name, scheme, theme) => {
  const { value, colour, share } = worn(theme, scheme);
  const at = (text: string | Rgba, fill: Rgba) => contrast(over(text, 1, fill), fill);
  /** A token's colour at `strength` of itself over another's fill: a hover, a badge's tint. */
  const tint = (token: string, strength: number, under: string | Rgba) => over(value(token), strength, typeof under === "string" ? colour(under) : under);
  const surfaces = ["background", "card", "popover", "muted", "accent", "secondary"];
  const dark = scheme === "dark";

  const pairs: [text: string, fills: string[]][] = [
    ["foreground", surfaces],
    ["card-foreground", ["card"]],
    ["popover-foreground", ["popover"]],
    ["accent-foreground", ["accent"]],
    ["secondary-foreground", ["secondary"]],
    ["muted-foreground", surfaces],
    ["faded-muted-foreground", ["background", "card"]],
    ["editor-placeholder", ["background", "card"]],
    // The charts' ticks.
    ["chart-muted", ["background", "card", "popover"]],
    ["primary", ["background", "card", "popover"]],
    ["primary-foreground", ["primary"]],
    ["ready-foreground", ["ready"]],
    ["destructive", surfaces],
    ["success", surfaces],
    ["warning", surfaces],
    ["success-foreground", ["success"]],
    ["warning-foreground", ["warning"]],
    ["sidebar-foreground", ["sidebar"]],
    ["sidebar-muted-foreground", ["sidebar", "places-row"]],
    ["sidebar-accent-foreground", ["sidebar-accent"]],
    // A count on the current place.
    ["sidebar-accent-muted-foreground", ["sidebar-accent"]],
    // A Window's bar.
    ["foreground", ["window-bar"]],
    ["pad-foreground", ["pad", "pad-key"]],
    ["pad-button-foreground", ["pad-button"]],
  ];
  it.each(pairs)("keeps %s at 4.5:1 or more on %s", (text, fills) => {
    for (const fill of fills) expect(at(value(text), colour(fill)), fill).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps words on a button under the pointer at 4.5:1 or more", () => {
    for (const under of ["background", "card"]) expect(at(value("primary-foreground"), tint("primary", 0.8, under)), under).toBeGreaterThanOrEqual(4.5);
    expect(at(value("ready-foreground"), tint("ready", 0.9, "card")), "ready").toBeGreaterThanOrEqual(4.5);
    expect(at(value("pad-button-foreground"), tint("pad-button", 0.8, "pad")), "the pad's button").toBeGreaterThanOrEqual(4.5);
    expect(at(value("pad-foreground"), tint("pad-key", 0.8, "pad")), "a key").toBeGreaterThanOrEqual(4.5);
    expect(at(value("foreground"), tint("accent", 0.5, "card")), "a row").toBeGreaterThanOrEqual(4.5);
  });

  // What the pad holds beside its keys: a field with its placeholder, and the day.
  it("keeps the pad's muted words at 4.5:1 or more, and its control edges and focus ring at 3:1", () => {
    const fields = dark ? [colour("pad"), tint("pad-input", share("control-fill"), "pad")] : [colour("pad")];
    for (const ground of fields) expect(at(value("pad-muted-foreground"), ground)).toBeGreaterThanOrEqual(4.5);
    expect(at(value("pad-input"), colour("pad")), "a field's edge").toBeGreaterThanOrEqual(3);
    expect(at(tint("pad-ring", share("focus-share"), "pad"), colour("pad")), "the focus ring").toBeGreaterThanOrEqual(3);
  });

  it("keeps the pad's second lines, at 80% of its text, at 4.5:1 or more", () => {
    expect(at(tint("pad-foreground", 0.8, "pad"), colour("pad"))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps a place under the pointer in the list at 4.5:1 or more", () => {
    const hover = tint("sidebar-accent", share("places-hover"), "sidebar");
    expect(at(value("sidebar-muted-foreground"), hover)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps a status's words at 4.5:1 or more on its own tint: a badge, a warning, a button that deletes", () => {
    // A red button under the pointer: 20% in light, its own share in dark.
    const strongest = dark ? share("destructive-fill-hover") : 0.2;
    for (const under of ["background", "card", "popover"]) {
      for (const strength of [0.1, strongest]) expect(at(value("destructive"), tint("destructive", strength, under)), `destructive ${strength} on ${under}`).toBeGreaterThanOrEqual(4.5);
      for (const strength of [0.1, 0.2]) {
        expect(at(value("warning"), tint("warning", strength, under)), `warning ${strength} on ${under}`).toBeGreaterThanOrEqual(4.5);
        expect(at(value("foreground"), tint("warning", strength, under)), `words ${strength} on ${under}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("keeps an unchosen tab's words, and its count, at 4.5:1 or more on the tabs' fill", () => {
    const label = dark ? colour("muted-foreground") : tint("foreground", share("idle-text-strength"), "muted");
    expect(at(label, colour("muted"))).toBeGreaterThanOrEqual(4.5);
    expect(at(over(label, share("count-opacity"), colour("muted")), colour("muted"))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the words in a field or an outlined button at 4.5:1 or more on its fill in dark", () => {
    if (!dark) return;
    for (const under of ["background", "card", "popover"])
      for (const fill of ["control-fill", "control-fill-hover"]) {
        const ground = tint("input", share(fill), under);
        expect(at(value("foreground"), ground), `${fill} on ${under}`).toBeGreaterThanOrEqual(4.5);
        if (fill === "control-fill") expect(at(value("muted-foreground"), ground), `placeholder on ${under}`).toBeGreaterThanOrEqual(4.5);
      }
  });

  it("keeps a report's faint figures (no spending, no Target) at 4.5:1 or more", () => {
    const text = dark ? over(value("muted-foreground"), share("faint-strength"), colour("card")) : colour("muted-foreground");
    for (const under of ["background", "card"]) expect(at(text, colour(under)), under).toBeGreaterThanOrEqual(4.5);
  });

  // An archived Account, a muted series: faded to the floor, its second lines in `faded-muted-foreground`.
  it("keeps what is set back at 4.5:1 or more in light", () => {
    if (dark) return;
    const page = colour("background");
    for (const ground of [page, colour("card"), tint("accent", 0.5, page)])
      for (const text of ["foreground", "faded-muted-foreground", "destructive", "warning", "success"])
        expect(at(over(over(value(text), 1, ground), share("fade-floor"), page), over(ground, share("fade-floor"), page)), text).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps an Allowance's letter on its colour's tint at 4.5:1 or more", () => {
    for (const slot of ["blue", "orange", "aqua", "yellow", "magenta", "green", "violet", "red"])
      expect(at(value("foreground"), tint(`chart-${slot}`, 0.25, "card")), slot).toBeGreaterThanOrEqual(4.5);
  });

  it("draws the focus ring at 3:1 or more, on the page and on the list of places", () => {
    for (const under of ["background", "card", "popover", "muted"])
      expect(at(tint("ring", share("focus-share"), under), colour(under)), under).toBeGreaterThanOrEqual(3);
    for (const under of ["sidebar", "places-row"]) expect(at(tint("places-focus", share("places-focus-share"), under), colour(under)), under).toBeGreaterThanOrEqual(3);
  });
});
