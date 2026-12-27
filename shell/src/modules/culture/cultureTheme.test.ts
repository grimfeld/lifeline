import { describe, expect, it } from "vitest";
import { themeById } from "@lifeline/core";
import { CULTURE_THEME } from "./cultureTheme";

/** WCAG's relative luminance of a `#rrggbb` colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** WCAG's contrast ratio of two `#rrggbb` colours. */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("contrast", () => {
  it("matches WCAG's worked values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });
});

describe("Culture's theme", () => {
  it("is registered, and dark whatever Lifeline's light or dark until its light version lands", () => {
    expect(themeById("culture")).toBe(CULTURE_THEME);
    expect(CULTURE_THEME.light).toBeUndefined();
  });

  it("wears the spec's dark colours", () => {
    expect(CULTURE_THEME.dark).toMatchObject({
      background: "#121316",
      card: "#1c1e23",
      popover: "#1c1e23",
      sidebar: "#1c1e23",
      muted: "#282b31",
      accent: "#282b31",
      secondary: "#282b31",
      foreground: "#f3f2ee",
      "muted-foreground": "#b0b2ba",
      border: "#2d3037",
      input: "#474b55",
      primary: "#d9f253",
      "primary-foreground": "#14170a",
      ring: "#d9f253",
      destructive: "#ff9c8f",
    });
  });

  it("names its two fonts, each falling back to a system font", () => {
    expect(CULTURE_THEME.dark["font-sans"]).toMatch(/^'Instrument Sans Variable', .*sans-serif$/);
    expect(CULTURE_THEME.dark["font-heading"]).toMatch(/^'Bricolage Grotesque Variable', .*sans-serif$/);
    expect(CULTURE_THEME.fonts).toBeTypeOf("function");
  });

  it("sets titles at 700 in the spec's sizes: 32px on a page; on the stage 38px, 54px from 1200px wide, 28px on a phone", () => {
    expect(CULTURE_THEME.dark).toMatchObject({
      "title-weight": "700",
      "page-title-size": "2rem",
      "page-title-lg-size": "2rem",
      "page-title-sm-size": "2rem",
      "stage-title-size": "2.375rem",
      "stage-title-size-wide": "3.375rem",
      "stage-title-size-narrow": "1.75rem",
    });
  });

  // Each text token over each fill it is drawn on reaches 4.5:1 (WCAG 1.4.3).
  const pairs: [text: string, fills: string[]][] = [
    ["foreground", ["background", "card", "muted"]],
    ["card-foreground", ["card"]],
    ["popover-foreground", ["popover"]],
    ["accent-foreground", ["accent"]],
    ["secondary-foreground", ["secondary"]],
    ["sidebar-foreground", ["sidebar"]],
    ["sidebar-accent-foreground", ["sidebar-accent"]],
    ["muted-foreground", ["background", "card", "popover", "muted", "accent", "sidebar"]],
    ["primary-foreground", ["primary"]],
    ["primary", ["background", "card"]],
    ["destructive", ["background", "card", "popover"]],
  ];
  for (const [text, fills] of pairs)
    for (const fill of fills)
      it(`keeps ${text} on ${fill} at 4.5:1 or more`, () => {
        const t = CULTURE_THEME.dark[text];
        const f = CULTURE_THEME.dark[fill];
        expect(t, text).toMatch(/^#[0-9a-f]{6}$/);
        expect(f, fill).toMatch(/^#[0-9a-f]{6}$/);
        expect(contrast(t!, f!)).toBeGreaterThanOrEqual(4.5);
      });
});
