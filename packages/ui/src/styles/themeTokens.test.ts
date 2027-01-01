import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrast, over, parse, wornTokens, type Rgba } from "./contrast";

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

  it("gives the sidebar a muted foreground of its own, equal to muted-foreground in either set (ADR 0148)", () => {
    for (const set of [block(/:root,\s*\.light/)!, block(/\.dark/)!]) expect(set["sidebar-muted-foreground"]).toBe(set["muted-foreground"]);
    expect(css).toContain("--color-sidebar-muted-foreground: var(--sidebar-muted-foreground);");
  });
});

// The tokens the Journal's theme sets (#885): in Lifeline's they are the page's own, so nothing looks different.
const PAGE_TOKENS = {
  page: "var(--background)",
  "page-surround": "var(--background)",
  "page-foreground": "var(--foreground)",
  "page-muted-foreground": "var(--muted-foreground)",
  "page-shadow": "none",
  link: "var(--primary)",
  "font-reading": "var(--font-sans)",
  "day-title-size": "var(--page-title-size)",
  "day-title-style": "normal",
  "reading-size": "0.95rem",
  "reading-size-phone": "1rem",
  "reading-size-read": "0.9rem",
  "reading-leading": "1.6",
  "day-title-size-narrow": "var(--day-title-size)",
  // Where a theme's list of places differs from its cards: a Window's bar, the
  // Phone dock's row of places, a row under the pointer and its focus ring.
  "window-bar": "var(--sidebar)",
  "places-row": "transparent",
  "places-hover": "50%",
  "places-focus": "var(--ring)",
  "places-focus-share": "50%",
  "places-scrollbar": "var(--sidebar-border)",
  // A Day's Mood colour: its share under the day's number (Month) and alone (Year).
  "mood-tint": "35%",
  "mood-shade": "70%",
  // The titles of a page's parts (a month, a Day picked in it, a Sheet) and of a page a person names.
  "part-title-font": "var(--font-sans)",
  "part-title-color": "var(--muted-foreground)",
  "part-title-size": "0.875rem",
  "part-title-sm-size": "0.875rem",
  "part-title-day-size": "1rem",
  "doc-title-font": "var(--font-sans)",
  "doc-title-weight": "600",
  "doc-title-size": "1.125rem",
  "doc-title-size-md": "0.875rem",
  "doc-title-fill": "var(--control-fill)",
  "review-title-size": "var(--doc-title-size)",
  "review-title-size-md": "var(--doc-title-size-md)",
  // A field's and an outlined button's fill in dark, and how strong a focus ring alone is drawn.
  "control-fill": "30%",
  "control-fill-hover": "50%",
  "control-fill-disabled": "80%",
  "focus-share": "50%",
  "focus-share-danger": "40%",
  // Over a Mood's colour, under its name.
  "mood-deepen": "none",
};

describe("the reading page's tokens (#885)", () => {
  it.each(["light", "dark"] as const)("have Lifeline's values in %s", (scheme) => {
    expect(wornTokens(css, scheme)).toMatchObject(PAGE_TOKENS);
  });

  it.each(["page", "page-surround", "page-foreground", "page-muted-foreground", "link", "window-bar", "places-row"])("registers %s as a Tailwind colour", (name) => {
    expect(css).toContain(`--color-${name}: var(--${name});`);
  });
});

// What a Money look sets beyond colours and fonts (spec #953): the face amounts are
// drawn in, the Card's corner, an Allowance ready to take an amount, and the fixed
// values the kit and the charts used to paint. Lifeline keeps what it always had.
const LOOK_TOKENS = {
  "font-amount": "var(--font-sans)",
  "radius-card": "var(--radius-xl)",
  ready: "var(--primary)",
  "ready-foreground": "var(--primary-foreground)",
  scrim: "#000",
  "chart-bar-radius": "2px",
  "chart-dot-ring": "#fff",
  "chart-cursor": "#ccc",
  "jar-shine": "#fff",
  "faint-strength": "40%",
  "destructive-fill-hover": "30%",
  "pad-muted-foreground": "var(--muted-foreground)",
  "pad-input": "var(--input)",
  "pad-ring": "var(--ring)",
  "card-title-weight": "500",
  "control-focus-share": "50%",
  "pad-choice-ring": "var(--ring)",
  "sidebar-accent-muted-foreground": "var(--sidebar-muted-foreground)",
};

describe("a look's tokens (spec #953)", () => {
  it.each(["light", "dark"] as const)("have Lifeline's values in %s", (scheme) => {
    expect(wornTokens(css, scheme)).toMatchObject(LOOK_TOKENS);
  });

  it.each(["ready", "ready-foreground", "scrim"])("registers %s as a Tailwind colour", (name) => {
    expect(css).toContain(`--color-${name}: var(--${name});`);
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
    ["sidebar-muted-foreground", ["sidebar", "sidebar-accent"]],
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

  const share = (name: string) => parseFloat(light[name]!) / 100;

  it("keeps a shelf tab's count, set back from its unchosen label, at 4.5:1 or more on the tabs' fill", () => {
    const muted = parse(light.muted!);
    const label = over(light.foreground!, share("idle-text-strength"), muted);
    expect(contrast(over(label, share("count-opacity"), muted), muted)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the editor's placeholder at 4.5:1 or more on the page and on the line the caret is in", () => {
    for (const ground of [parse(light.background!), over(light.muted!, 0.4, parse(light.background!))]) expect(contrast(light["editor-placeholder"]!, ground)).toBeGreaterThanOrEqual(4.5);
  });

  // A Calendar row or block: its times in `tinted-muted-foreground`, on its colour's tint (10% in
  // Upcoming, 18% for a block), faded to the floor once done (`faded-60`), and in
  // Upcoming once more when its day is past (`faded-70`).
  const tints = ["muted-foreground", "chart-blue", "chart-orange", "chart-aqua", "chart-yellow", "chart-magenta", "chart-green", "chart-violet", "chart-red"];
  it.each([
    ["a row of Upcoming", 0.1, 0],
    ["a done row of Upcoming", 0.1, 1],
    ["a done row of a past day", 0.1, 2],
    ["a block", 0.18, 0],
    ["a done block", 0.18, 1],
  ] as const)("keeps the time on %s at 4.5:1 or more, and its tick's edge at 3:1", (_what, tint, fades) => {
    const page = parse(light.background!);
    const opacity = Math.max(0.6, share("fade-floor")) ** fades;
    for (const name of tints) {
      const ground = over(light[name]!, tint, page);
      const drawn = (c: Rgba) => over(c, opacity, page);
      expect(contrast(drawn(over(light["tinted-muted-foreground"]!, 1, ground)), drawn(ground)), name).toBeGreaterThanOrEqual(4.5);
      // A done row's tick is filled, so an open one is faded once at most.
      if (fades < 2) expect(contrast(drawn(parse(light["tick-edge"]!)), drawn(ground)), `${name}'s tick`).toBeGreaterThanOrEqual(3);
    }
  });
});

// A set-back row anywhere else (a done Task, a muted series): on the page, a card or a
// row under the pointer, faded to the floor. `faded-*` turns its muted text to
// `faded-muted-foreground`; its other colours are only faded.
describe("what `faded-*` sets back in light", () => {
  const light = wornTokens(css, "light");
  const page = parse(light.background!);
  const floor = parseFloat(light["fade-floor"]!) / 100;
  const grounds: [string, Rgba][] = [["the page", page], ["a card", parse(light.card!)], ["a row under the pointer", over(light.accent!, 0.5, page)]];
  it.each(grounds)("keeps its words at 4.5:1 or more on %s", (_where, ground) => {
    for (const text of ["foreground", "faded-muted-foreground", "destructive", "warning", "success"])
      expect(contrast(over(over(light[text]!, 1, ground), floor, page), over(ground, floor, page)), text).toBeGreaterThanOrEqual(4.5);
  });

  it("reads its muted words no stronger than those of a row that isn't set back", () => {
    expect(contrast(over(light["faded-muted-foreground"]!, floor, page), page)).toBeLessThan(contrast(light["muted-foreground"]!, page));
  });
});

describe("the dark set", () => {
  it("leaves a set-back area's muted text as it is", () => {
    const dark = wornTokens(css, "dark");
    expect(dark["faded-muted-foreground"]).toBe(dark["muted-foreground"]);
  });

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
      "count-opacity": "60%",
      "fade-floor": "0%",
      "editor-placeholder": "#888888",
      "tick-edge": "oklch(1 0 0 / 10%)",
      "tinted-muted-foreground": "oklch(0.708 0 0)",
    });
  });

  it("sets no `color-scheme`: native controls and scrollbars stay as today in dark, and take the browser's light ones in light", () => {
    expect(css).not.toMatch(/color-scheme\s*:/);
  });
});

// The pad Money keys amounts on (spec #948): tokens of its own, so a Money look can
// give it colours apart (#946's part 7). In Lifeline's theme they are picked from
// the kit's own, so they follow each scope's colours and pass where those do.
describe("the pad's tokens", () => {
  const PAD_TOKENS = {
    pad: "var(--card)",
    "pad-foreground": "var(--card-foreground)",
    "pad-key": "var(--muted)",
    "pad-button": "var(--primary)",
    "pad-button-foreground": "var(--primary-foreground)",
  };

  it.each(["light", "dark"] as const)("have Lifeline's values in %s", (scheme) => {
    expect(wornTokens(css, scheme)).toMatchObject(PAD_TOKENS);
  });

  it.each(Object.keys(PAD_TOKENS))("registers %s as a Tailwind colour", (name) => {
    expect(css).toContain(`--color-${name}: var(--${name});`);
  });

  it.each(["light", "dark"] as const)("keeps the pad's text at 4.5:1 or more on the pad, a key and its button in %s", (scheme) => {
    const set = wornTokens(css, scheme);
    const value = (name: string): string => {
      const v = set[name]!;
      const ref = /^var\(--([\w-]+)\)$/.exec(v);
      return ref ? value(ref[1]!) : v;
    };
    for (const fill of ["pad", "pad-key"]) expect(contrast(value("pad-foreground"), value(fill)), fill).toBeGreaterThanOrEqual(4.5);
    expect(contrast(value("pad-button-foreground"), value("pad-button"))).toBeGreaterThanOrEqual(4.5);
  });
});
