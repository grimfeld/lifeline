import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { themeById } from "@lifeline/core";
import { CULTURE_THEME } from "./cultureTheme";

/** A colour as sRGB channels from 0 to 1, gamma-encoded as the browser composites them, and its alpha. */
type Rgba = { rgb: [number, number, number]; alpha: number };

/** `#rrggbb`, `#rrggbbaa`, `oklch(L C H)` or `oklch(L C H / a)` (L and a as numbers or percentages), as the browser reads it. */
function parse(colour: string): Rgba {
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(colour);
  if (hex) {
    const rgb = [0, 2, 4].map((i) => parseInt(hex[1]!.slice(i, i + 2), 16) / 255) as [number, number, number];
    return { rgb, alpha: hex[2] ? parseInt(hex[2], 16) / 255 : 1 };
  }
  const ok = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)(%?))?\s*\)$/.exec(colour);
  if (!ok) throw new Error(`not a colour this test reads: ${colour}`);
  const L = Number(ok[1]) / (ok[2] ? 100 : 1);
  const [C, h] = [Number(ok[3]), (Number(ok[4]) * Math.PI) / 180];
  const [a, b] = [C * Math.cos(h), C * Math.sin(h)];
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  const rgb = linear.map((c) => Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))) as [number, number, number];
  return { rgb, alpha: ok[5] === undefined ? 1 : Number(ok[5]) / (ok[6] ? 100 : 1) };
}

/** `colour` at `share` (0 to 1) of its own alpha, laid over the opaque `ground`: `color-mix(in oklab, colour share, transparent)` drawn over it. */
function over(colour: string, share: number, ground: Rgba): Rgba {
  const { rgb, alpha } = parse(colour);
  const a = alpha * share;
  return { rgb: rgb.map((c, i) => a * c + (1 - a) * ground.rgb[i]!) as [number, number, number], alpha: 1 };
}

/** WCAG's relative luminance of an opaque colour. */
function luminance({ rgb }: Rgba): number {
  const [r, g, b] = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** WCAG's contrast ratio of two opaque colours, each a CSS colour or already parsed. */
function contrast(a: string | Rgba, b: string | Rgba): number {
  const [hi, lo] = [luminance(typeof a === "string" ? parse(a) : a), luminance(typeof b === "string" ? parse(b) : b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("contrast", () => {
  it("matches WCAG's worked values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });

  it("reads oklch as the browser does, and lays a colour over another at a share", () => {
    expect(contrast("oklch(1 0 0)", "oklch(0 0 0)")).toBeCloseTo(21, 3);
    // #808080 is oklch(59.99% 0 0), and #ff0000 oklch(62.8% 0.2577 29.23) (CSS Color 4's conversions).
    expect(parse("oklch(59.99% 0 0)").rgb.map((c) => Math.round(c * 255))).toEqual([128, 128, 128]);
    expect(parse("oklch(0.628 0.2577 29.23)").rgb.map((c) => Math.round(c * 255))).toEqual([255, 0, 0]);
    expect(over("#000000", 0.5, parse("#ffffff")).rgb).toEqual([0.5, 0.5, 0.5]);
    expect(over("#00000080", 1, parse("#ffffff")).rgb[0]).toBeCloseTo(0.498, 3);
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

describe("Culture's theme draws", () => {
  it("the drawn objects with the spec's values (the same in dark and light), keeping today's where the cover's colour would go", () => {
    expect(CULTURE_THEME.dark).toMatchObject({
      // A shelved book.
      "book-page": "#f4eddd",
      "book-page-line": "#c9bfa8",
      "book-spine-shade": "#00000033",
      "book-spine-light": "#ffffff33",
      // The open book on Now, and its fold.
      paper: "#f6f0e2",
      "paper-foreground": "#2a241a",
      "paper-line": "#d8ccb2",
      "book-fold": "#6b5a3c66",
      // A poster and its episode strip.
      "poster-frame": "#1a1b20",
      "poster-rim": "#6b6f7a",
      "poster-glow-size": "22px",
      "poster-strip": "#6b6f7a",
      "poster-strip-fill": "#ffcf4a",
      // The screen on Now and its bar.
      "screen-bezel": "#08090b",
      "screen-bar": "#08090b",
      "screen-foreground": "#f3f2ee",
      // A record in the Discotheque.
      "record-disc": "#0c0d10",
      "record-groove": "#1b1c21",
      "record-groove-light": "#2c2e35",
      // The deck on Now.
      "deck-platter": "#d9d5cc",
      "deck-platter-end": "#b3aea2",
      "deck-record": "#17181c",
      "deck-groove": "#26282e",
      "deck-arm": "#f4f2ec",
      // A game case.
      case: "#39435c",
      "case-rim": "#6f7c99",
      // The handheld on Now.
      handheld: "#3c4152",
      "handheld-end": "#2a2e3b",
      "handheld-bezel": "#101218",
      "handheld-pad": "#14161d",
      "handheld-key": "#e0563f",
      "handheld-key-2": "#f0b33c",
      // The planks of each place, a missing cover, what is current.
      "plank-nightstand": "#6b4c30",
      "plank-library": "#5a4027",
      plank: "#2a2d34",
      "cover-missing": "#26292f",
      "stage-current": "#d9f253",
    });
    // No colour is read from a cover yet: the record's label and the poster's glow keep Lifeline's.
    expect(CULTURE_THEME.dark).not.toHaveProperty("record-label");
    expect(CULTURE_THEME.dark).not.toHaveProperty("poster-glow");
  });

  it("the text on the open book's paper, on the screen's bar and on a missing cover at 4.5:1 or more", () => {
    const worn = wornTokens("dark", CULTURE_THEME.dark);
    expect(contrast(worn["paper-foreground"]!, worn.paper!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(worn["paper-muted-foreground"]!, worn.paper!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(worn["screen-foreground"]!, worn["screen-bar"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(worn["screen-muted-foreground"]!, worn["screen-bar"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(worn["muted-foreground"]!, worn["cover-missing"]!)).toBeGreaterThanOrEqual(4.5);
  });
});

// The heart and the stars (ADR 0035), and the chips that filter by the heart (#849).
describe("the Marks", () => {
  const lifeline = { light: wornTokens("light"), dark: wornTokens("dark") };
  const culture = wornTokens("dark", CULTURE_THEME.dark);

  it("keep today's colours in Lifeline's theme", () => {
    const same = {
      love: "oklch(64.5% 0.246 16.439)",
      "love-soft": "oklch(71.2% 0.194 13.428)",
      "love-foreground": "#ffffff",
      "love-muted-foreground": "#ffffffb3",
      star: "oklch(82.8% 0.189 84.429)",
      "star-hover": "oklch(87.9% 0.169 91.605)",
      "star-glance": "oklch(76.9% 0.188 70.08)",
    };
    // On a Gallery's tile they are the red and yellow slots.
    expect(lifeline.light).toMatchObject({ ...same, "love-tile": lifeline.light["chart-red"], "star-tile": lifeline.light["chart-yellow"] });
    expect(lifeline.dark).toMatchObject({ ...same, "love-tile": lifeline.dark["chart-red"], "star-tile": lifeline.dark["chart-yellow"] });
  });

  it("take the spec's love and star colours in Culture's theme", () => {
    expect(CULTURE_THEME.dark).toMatchObject({
      love: "#ff6b6b",
      "love-soft": "#ff6b6b",
      "love-tile": "#ff6b6b",
      star: "#ffc53d",
      "star-hover": "#ffc53d",
      "star-glance": "#ffc53d",
      "star-tile": "#ffc53d",
    });
  });

  it.each(["love", "love-soft", "love-tile", "star", "star-glance", "star-tile"])("read at 4.5:1 or more in Culture's theme: %s on each fill", (mark) => {
    for (const fill of ["background", "card", "popover", "muted"]) expect(contrast(culture[mark]!, culture[fill]!), fill).toBeGreaterThanOrEqual(4.5);
  });

  it("keep a pressed Liked chip's words and count, and the Liked button's, at 4.5:1 or more on the love fill in Culture's theme", () => {
    // The chips of Cinema and Discotheque, then the kit's LikeButton (the primary button's text).
    for (const text of ["love-foreground", "love-muted-foreground", "primary-foreground"]) expect(contrast(culture[text]!, culture.love!), text).toBeGreaterThanOrEqual(4.5);
    // The button under the pointer: the love fill at 90% over the card.
    expect(contrast(culture["primary-foreground"]!, over(culture.love!, 0.9, parse(culture.card!)))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("Culture's status words and Part squares", () => {
  const worn = wornTokens("dark", CULTURE_THEME.dark);

  it.each(["success", "warning"])("keep %s, left as Lifeline's, at 4.5:1 or more on the page and on a card", (tone) => {
    for (const fill of ["background", "card"]) expect(contrast(worn[tone]!, worn[fill]!), fill).toBeGreaterThanOrEqual(4.5);
  });

  it("keep a shelf tab's count, set back from its label, at 4.5:1 or more on the tabs' fill (today's 60% in Lifeline's theme)", () => {
    expect(wornTokens("dark")["count-opacity"]).toBe("60%");
    const share = parseFloat(worn["count-opacity"]!) / 100;
    expect(contrast(over(worn["muted-foreground"]!, share, parse(worn.muted!)), worn.muted!)).toBeGreaterThanOrEqual(4.5);
  });

  it("keep the number of a Part read with no date, on the primary at 60%, at 4.5:1 or more", () => {
    for (const under of ["background", "card", "popover"]) expect(contrast(worn["primary-foreground"]!, over(worn.primary!, 0.6, parse(worn[under]!))), under).toBeGreaterThanOrEqual(4.5);
  });
});

/** The kit's tokens (globals.css): what Lifeline's theme sets in either scheme, then its light and its dark set. */
const kitCss = readFileSync(fileURLToPath(new URL("../../../../packages/ui/src/styles/globals.css", import.meta.url)), "utf8");
function kitBlock(selector: RegExp): Record<string, string> {
  const m = new RegExp(`^${selector.source}\\s*\\{([^}]*)\\}`, "m").exec(kitCss.replace(/\/\*[\s\S]*?\*\//g, ""));
  if (!m) throw new Error(`no ${selector.source} block in globals.css`);
  return Object.fromEntries([...m[1]!.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v!.trim()]));
}

/** Every token an area wears in `scheme`, with a theme's own values over the kit's. */
function wornTokens(scheme: "light" | "dark", own: Record<string, string> = {}): Record<string, string> {
  return { ...kitBlock(/:root,\s*\[data-theme\]/), ...kitBlock(scheme === "light" ? /:root,\s*\.light/ : /\.dark/), ...own };
}

// The stage (ADR 0140) lays the work's cover, blurred, under a layer of the theme's
// colour and strength. Whatever the cover, from all white to all black, every text on
// it reads at 4.5:1 or more (WCAG 1.4.3), and the bar under the chosen work at 3:1
// (WCAG 1.4.11). Without a cover the layer lies over the page's background.
describe.each([
  ["Lifeline's theme, light", "light", {}],
  ["Lifeline's theme, dark", "dark", {}],
  ["Culture's theme, dark", "dark", CULTURE_THEME.dark],
] as const)("the stage in %s", (_name, scheme, own) => {
  const t = wornTokens(scheme, own);
  const strength = parseFloat(t["stage-layer-strength"]!) / 100;
  const covers = [
    ["an all-white cover", "#ffffff"],
    ["an all-black cover", "#000000"],
    ["no cover", t.background!],
  ] as const;

  it.each(covers)("keeps every text at 4.5:1 or more over %s", (_cover, cover) => {
    const ground = over(t["stage-layer"]!, strength, parse(cover));
    // Its second lines (since when, maker and year, the artwork's place).
    expect(contrast(t["stage-muted-foreground"]!, ground), "second lines").toBeGreaterThanOrEqual(4.5);
    // Its title and progress.
    expect(contrast(t.foreground!, ground), "title").toBeGreaterThanOrEqual(4.5);
    // Its outline buttons (Finish, ⋯, the fold): the background, or 30% of the input colour in dark.
    const button = scheme === "dark" ? over(t.input!, 0.3, ground) : parse(t.background!);
    expect(contrast(t.foreground!, button), "outline buttons").toBeGreaterThanOrEqual(4.5);
    // The bar under the strip's chosen work.
    expect(contrast(t["stage-current"]!, ground), "the chosen work's bar").toBeGreaterThanOrEqual(3);
  });
});

describe("the stage's layer", () => {
  it("is today's 90% of the background in Lifeline's theme, and 70% of near-black in Culture's dark", () => {
    expect(wornTokens("light")).toMatchObject({ "stage-layer": "oklch(1 0 0)", "stage-layer-strength": "90%" });
    expect(wornTokens("dark")).toMatchObject({ "stage-layer": "oklch(0.145 0 0)", "stage-layer-strength": "90%" });
    expect(CULTURE_THEME.dark).toMatchObject({ "stage-layer": "#0c0d10", "stage-layer-strength": "70%", "stage-muted-foreground": "#d3d4d9" });
  });
});
