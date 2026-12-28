import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrast, over, parse, wornTokens } from "./contrast";

// The kit's light and dark token sets (globals.css), which a ThemeScope switches
// between with its `light` / `dark` class (ADR 0143).
const css = readFileSync(fileURLToPath(new URL("./globals.css", import.meta.url)), "utf8");

describe("the kit's token sets", () => {
  /** The declarations of the first rule whose selector list is exactly `selector`. */
  const block = (selector: RegExp) => {
    const m = new RegExp(`^${selector.source}\\s*\\{([^}]*)\\}`, "m").exec(css);
    return m ? Object.fromEntries([...m[1]!.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v!.trim()])) : null;
  };

  it("declares the light set under a `light` class too, so a light area inside a dark page is light", () => {
    const light = block(/:root,\s*\.light/);
    expect(light).not.toBeNull();
    expect(light!.background).toBe("oklch(1 0 0)");
    expect(light!.foreground).toBe("oklch(0.145 0 0)");
  });

  it("re-declares every colour the dark set changes, so either class flips the whole set", () => {
    const light = block(/:root,\s*\.light/)!;
    const dark = block(/\.dark/)!;
    for (const name of Object.keys(dark)) expect(light, name).toHaveProperty(name);
  });
});

// Lifeline in light (#850) reads as well as in dark: text at 4.5:1 or more (WCAG
// 1.4.3), control edges and focus rings at 3:1 or more as drawn (WCAG 1.4.11).
describe("the light set's contrast", () => {
  const light = wornTokens(css, "light");
  const ratio = (a: string, b: string) => contrast(light[a]!, light[b]!);
  /** Where a control or a mark sits: the page, a card, a popover, and the muted fills (secondary, accent, sidebar). */
  const surfaces = ["background", "card", "popover", "muted", "secondary", "accent", "sidebar"];

  const text: [text: string, fills: string[]][] = [
    ["foreground", surfaces],
    ["card-foreground", ["card"]],
    ["popover-foreground", ["popover"]],
    ["accent-foreground", ["accent"]],
    ["secondary-foreground", ["secondary"]],
    ["sidebar-foreground", ["sidebar"]],
    ["sidebar-accent-foreground", ["sidebar-accent"]],
    ["sidebar-primary-foreground", ["sidebar-primary"]],
    ["muted-foreground", ["background", "card", "popover", "muted", "accent", "sidebar"]],
    ["primary-foreground", ["primary"]],
    ["primary", ["background", "card", "popover"]],
    ["destructive", ["background", "card", "popover"]],
    ["success", ["background", "card", "popover"]],
    ["warning", ["background", "card", "popover"]],
    ["success-foreground", ["success"]],
    ["warning-foreground", ["warning"]],
  ];
  for (const [t, fills] of text) it(`keeps ${t} at 4.5:1 or more on ${fills.join(", ")}`, () => {
    for (const fill of fills) expect(ratio(t, fill), fill).toBeGreaterThanOrEqual(4.5);
  });

  // A badge or a note in a status colour: its words over its own tint (`bg-destructive/10 text-destructive`, the warning at 15%).
  it.each(["destructive", "success", "warning"])("keeps %s at 4.5:1 or more on its own tint, up to 15%, on the page and a card", (status) => {
    for (const share of [0.1, 0.15])
      for (const fill of ["background", "card"])
        expect(contrast(light[status]!, over(light[status]!, share, parse(light[fill]!))), `${share} on ${fill}`).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the named slots, text-safe, at 4.5:1 or more on the page and a card", () => {
    for (const slot of ["blue", "orange", "aqua", "yellow", "magenta", "green", "violet", "red"])
      for (const fill of ["background", "card"]) expect(ratio(`chart-${slot}`, fill), `${slot} on ${fill}`).toBeGreaterThanOrEqual(4.5);
  });

  it("draws a control's edge (input, select, textarea, checkbox: `border-input`) at 3:1 or more on every surface", () => {
    for (const fill of surfaces) expect(ratio("input", fill), fill).toBeGreaterThanOrEqual(3);
  });

  it("draws a focus ring at 3:1 or more as the kit draws it: its edge whole, its halo at 50% (`ring-ring/50`, `outline-ring/50`)", () => {
    for (const ring of ["ring", "sidebar-ring"])
      for (const fill of surfaces) {
        expect(ratio(ring, fill), `${ring} on ${fill}`).toBeGreaterThanOrEqual(3);
        expect(contrast(over(light[ring]!, 0.5, parse(light[fill]!)), light[fill]!), `${ring} at 50% on ${fill}`).toBeGreaterThanOrEqual(3);
      }
  });

  // The heart and the stars (ADR 0035): read at 4.5:1 where they sit, their hover and a tile's at 3:1 (a mark is an icon).
  it.each(["love", "star", "star-glance"])("keeps the mark %s at 4.5:1 or more on every surface", (mark) => {
    for (const fill of surfaces) expect(ratio(mark, fill), fill).toBeGreaterThanOrEqual(4.5);
  });

  it.each(["love-soft", "star-hover", "love-tile", "star-tile"])("keeps the mark %s at 3:1 or more on every surface", (mark) => {
    for (const fill of surfaces) expect(ratio(mark, fill), fill).toBeGreaterThanOrEqual(3);
  });

  it("keeps a pressed Liked chip's words and count, and the Liked button's, at 4.5:1 or more on the love fill", () => {
    for (const t of ["love-foreground", "love-muted-foreground", "primary-foreground"]) expect(ratio(t, "love"), t).toBeGreaterThanOrEqual(4.5);
    // The button under the pointer: the love fill at 90% over the card.
    expect(contrast(light["primary-foreground"]!, over(light.love!, 0.9, parse(light.card!)))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the dark set", () => {
  // Dark is today's look (#850): what light changed is pinned at today's values in dark.
  it("keeps today's control edge, focus ring and Marks", () => {
    expect(wornTokens(css, "dark")).toMatchObject({
      input: "oklch(1 0 0 / 15%)",
      border: "oklch(1 0 0 / 10%)",
      ring: "oklch(0.556 0 0)",
      "sidebar-ring": "oklch(0.556 0 0)",
      love: "oklch(64.5% 0.246 16.439)",
      "love-soft": "oklch(71.2% 0.194 13.428)",
      "love-foreground": "#ffffff",
      "love-muted-foreground": "#ffffffb3",
      star: "oklch(82.8% 0.189 84.429)",
      "star-hover": "oklch(87.9% 0.169 91.605)",
      "star-glance": "oklch(76.9% 0.188 70.08)",
      "love-tile": "#e66767",
      "star-tile": "#c98500",
    });
  });

  it("sets no `color-scheme`: native controls and scrollbars stay as today in dark, and take the browser's light ones in light", () => {
    expect(css).not.toMatch(/color-scheme\s*:/);
  });
});
