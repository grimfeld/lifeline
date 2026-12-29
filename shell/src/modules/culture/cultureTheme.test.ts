import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { themeById } from "@lifeline/core";
import { contrast, over, parse, wornTokens as kitWornTokens } from "@lifeline/ui/src/styles/contrast";
import { CULTURE_THEME } from "./cultureTheme";

// A theme without a light version would be worn dark always: the tests below then fail on an empty map.
const light: Record<string, string> = CULTURE_THEME.light ?? {};
const versions = [
  ["dark", CULTURE_THEME.dark],
  ["light", light],
] as const;

describe("Culture's theme", () => {
  // The reading page's tokens (#885): Culture sets none, so they follow its own colours, font and title size.
  it.each(["dark", "light"] as const)("keeps Lifeline's values of the reading page's tokens in %s, following its own", (scheme) => {
    const css = readFileSync(fileURLToPath(new URL("../../../../packages/ui/src/styles/globals.css", import.meta.url)), "utf8");
    const own = CULTURE_THEME[scheme]!;
    const worn = kitWornTokens(css, scheme, own);
    const value = (name: string): string => worn[name]!.replace(/var\(--([\w-]+)\)/g, (_, of: string) => value(of));
    const follows = { page: "background", "page-surround": "background", "page-foreground": "foreground", "page-muted-foreground": "muted-foreground", link: "primary", "font-reading": "font-sans", "day-title-size": "page-title-size", "places-scrollbar": "sidebar-border" };
    for (const [token, of] of Object.entries(follows)) {
      expect(own, token).not.toHaveProperty(token);
      expect(value(token), token).toBe(own[of]);
    }
    expect([value("page-shadow"), value("day-title-style"), value("reading-size"), value("reading-size-phone"), value("reading-size-read"), value("reading-leading")]).toEqual(["none", "normal", "0.95rem", "1rem", "0.9rem", "1.6"]);
  });

  it("is registered, with a light and a dark version that set the same tokens", () => {
    expect(themeById("culture")).toBe(CULTURE_THEME);
    expect(Object.keys(light).sort()).toEqual(Object.keys(CULTURE_THEME.dark).sort());
  });

  it("wears the spec's light colours, its main button black: no lime", () => {
    expect(light).toMatchObject({
      background: "#f4f5f6",
      card: "#ffffff",
      popover: "#ffffff",
      sidebar: "#ffffff",
      muted: "#e9ebee",
      accent: "#e9ebee",
      secondary: "#e9ebee",
      "sidebar-accent": "#e9ebee",
      foreground: "#16181d",
      "card-foreground": "#16181d",
      "popover-foreground": "#16181d",
      "secondary-foreground": "#16181d",
      "accent-foreground": "#16181d",
      "sidebar-foreground": "#16181d",
      "sidebar-accent-foreground": "#16181d",
      "muted-foreground": "#555a66",
      "sidebar-muted-foreground": "#555a66",
      border: "#dfe2e6",
      "sidebar-border": "#dfe2e6",
      input: "#b4b9c2",
      primary: "#16181d",
      "primary-foreground": "#ffffff",
      ring: "#16181d",
      "sidebar-ring": "#16181d",
      destructive: "#b3261e",
      love: "#cc2f3a",
      "love-soft": "#cc2f3a",
      "love-tile": "#cc2f3a",
      star: "#8a5200",
      "star-hover": "#8a5200",
      "star-glance": "#8a5200",
      "star-tile": "#8a5200",
      "stage-current": "#425a00",
      "plank-nightstand": "#b98d5e",
      "frame-mat": "#ffffff",
      frame: "#b4b9c2",
      wall: "#eceef0",
      "cover-missing": "#e7e9ec",
    });
    expect(Object.values(light)).not.toContain("#d9f253");
  });

  it("keeps the dark version's drawn objects, fonts and titles in light", () => {
    // All but what sits on the page itself: the deck's Tracks, and the light round a poster.
    const drawn = /^(book-|paper|poster-|screen-|record-|deck(-|$)|case|handheld|font-|title-|page-title-|stage-title-)/;
    const onThePage = /^(poster-glow|deck-foreground|deck-muted-foreground|deck-heard|deck-heard-foreground)$/;
    const pick = (tokens: Record<string, string>) => Object.fromEntries(Object.entries(tokens).filter(([name]) => drawn.test(name) && !onThePage.test(name)));
    expect(pick(light)).toEqual(pick(CULTURE_THEME.dark));
    expect(Object.keys(pick(light)).length).toBeGreaterThan(40);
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
      "sidebar-muted-foreground": "#b0b2ba",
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
    ["sidebar-muted-foreground", ["sidebar", "sidebar-accent"]],
    ["muted-foreground", ["background", "card", "popover", "muted", "accent", "sidebar"]],
    ["primary-foreground", ["primary"]],
    ["primary", ["background", "card"]],
    ["destructive", ["background", "card", "popover"]],
  ];
  for (const [scheme, tokens] of versions)
    for (const [text, fills] of pairs)
      for (const fill of fills)
        it(`keeps ${text} on ${fill} at 4.5:1 or more in ${scheme}`, () => {
          const t = tokens[text];
          const f = tokens[fill];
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
      "screen-watched": "#ffcf4a",
      "screen-watched-foreground": "#1a1300",
      // A record in the Discotheque.
      "record-disc": "#0c0d10",
      "record-groove": "#1b1c21",
      "record-groove-light": "#2c2e35",
      // The deck on Now.
      deck: "transparent",
      "deck-shadow": "none",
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
      // The Nightstand's plank, a missing cover, what is current.
      "plank-nightstand": "#6b4c30",
      "cover-missing": "#26292f",
      "stage-current": "#d9f253",
    });
    // No colour is read from a cover yet: the record's label and, in dark, the poster's glow keep Lifeline's.
    expect(CULTURE_THEME.dark).not.toHaveProperty("record-label");
    expect(CULTURE_THEME.dark["poster-glow"]).toBe(wornTokens("dark")["poster-glow"]);
  });

  it("what is read, watched or heard, and a plank's button, in the design's colours: grey or pale green, yellow, and the quiet panel", () => {
    expect(CULTURE_THEME.dark).toMatchObject({ "part-read": "#565b67", "deck-heard": "#565b67", "plank-button": "#1c1e23" });
    expect(light).toMatchObject({ "part-read": "#cdd8a0", "deck-heard": "#cdd8a0", "plank-button": "#ffffff" });
  });

  it.each(["light", "dark"] as const)("and leaves them the primary's, the glass's and the deck's in Lifeline's %s", (scheme) => {
    const t = wornTokens(scheme);
    for (const name of ["part-read", "plank-button"]) expect([t[name], t[`${name}-foreground`]], name).toEqual([t.primary, t["primary-foreground"]]);
    expect([t["screen-watched"], t["screen-watched-foreground"]]).toEqual([t["screen-foreground"], t["screen-bar"]]);
    expect([t["deck-heard"], t["deck-heard-foreground"]]).toEqual([t["deck-foreground"], t.deck]);
    expect(t["stage-control"]).toBe(t.input);
  });

  it.each(versions)("their words at 4.5:1 or more in %s", (scheme, tokens) => {
    const worn = wornTokens(scheme, tokens);
    for (const name of ["part-read", "screen-watched", "deck-heard", "plank-button"]) expect(contrast(worn[`${name}-foreground`]!, worn[name]!), name).toBeGreaterThanOrEqual(4.5);
  });

  it("a light round its posters that shows on the pale page", () => {
    const page = parse(light.background!);
    expect(contrast(over(light["poster-glow"]!, 1, page), page)).toBeGreaterThanOrEqual(1.5);
  });

  it.each(versions)("the text on the open book's paper, on the screen's bar and on a missing cover at 4.5:1 or more in %s", (scheme, tokens) => {
    const worn = wornTokens(scheme, tokens);
    expect(contrast(worn["paper-foreground"]!, worn.paper!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(worn["paper-muted-foreground"]!, worn.paper!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(worn["screen-foreground"]!, worn["screen-bar"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(worn["screen-muted-foreground"]!, worn["screen-bar"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(worn["muted-foreground"]!, worn["cover-missing"]!)).toBeGreaterThanOrEqual(4.5);
  });
});

// A shelved cover's edge (DrawnBook, DrawnSleeve): a white cover on the pale page
// would lose its edge in light, so Culture's light draws a hairline round it; the
// kit and Culture's dark draw none, as before.
describe("a shelved cover's edge", () => {
  it("is drawn in Culture's light only", () => {
    expect(wornTokens("light")["cover-edge"]).toBe("transparent");
    expect(wornTokens("dark")["cover-edge"]).toBe("transparent");
    expect(CULTURE_THEME.dark["cover-edge"]).toBe("transparent");
  });

  it("reads round a white cover on the page and on a card in Culture's light", () => {
    const worn = wornTokens("light", light);
    const edge = over(light["cover-edge"]!, 1, parse("#ffffff"));
    for (const ground of ["background", "card"]) expect(contrast(edge, worn[ground]!), ground).toBeGreaterThanOrEqual(1.5);
  });
});

// The heart and the stars (ADR 0035), and the chips that filter by the heart (#849).
describe("the Marks", () => {
  const lifeline = { light: wornTokens("light"), dark: wornTokens("dark") };
  const culture = wornTokens("dark", CULTURE_THEME.dark);
  const cultureLight = wornTokens("light", light);

  it("keep today's colours in Lifeline's dark, and on a Gallery's tile the red and yellow slots in either", () => {
    expect(lifeline.dark).toMatchObject({
      love: "oklch(64.5% 0.246 16.439)",
      "love-soft": "oklch(71.2% 0.194 13.428)",
      "love-foreground": "#ffffff",
      "love-muted-foreground": "#ffffffb3",
      star: "oklch(82.8% 0.189 84.429)",
      "star-hover": "oklch(87.9% 0.169 91.605)",
      "star-glance": "oklch(76.9% 0.188 70.08)",
    });
    expect(lifeline.light).toMatchObject({ "love-tile": lifeline.light["chart-red"], "star-tile": lifeline.light["chart-yellow"] });
    expect(lifeline.dark).toMatchObject({ "love-tile": lifeline.dark["chart-red"], "star-tile": lifeline.dark["chart-yellow"] });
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

  // In light the spec's red is 4.4:1 on the quiet fill. The heart is only ever a
  // shape or a fill, never text, so there it needs 3:1 (WCAG 1.4.11).
  it.each(["love", "love-soft", "love-tile", "star", "star-hover", "star-glance", "star-tile"])("read on each fill in Culture's theme, light: %s", (mark) => {
    for (const fill of ["background", "card", "popover"]) expect(contrast(cultureLight[mark]!, cultureLight[fill]!), fill).toBeGreaterThanOrEqual(4.5);
    expect(contrast(cultureLight[mark]!, cultureLight.muted!), "muted").toBeGreaterThanOrEqual(mark.startsWith("love") ? 3 : 4.5);
  });

  it("keep a pressed Liked chip's words and count, and the Liked button's, at 4.5:1 or more on the love fill in Culture's theme, light", () => {
    // Opaque words, so their contrast is what is drawn.
    for (const text of ["love-foreground", "love-muted-foreground", "primary-foreground"]) {
      expect(cultureLight[text], text).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrast(cultureLight[text]!, cultureLight.love!), text).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(cultureLight["primary-foreground"]!, over(cultureLight.love!, 0.9, parse(cultureLight.card!)))).toBeGreaterThanOrEqual(4.5);
  });

  it("keep a pressed Liked chip's words and count, and the Liked button's, at 4.5:1 or more on the love fill in Culture's theme", () => {
    // The chips of Cinema and Discotheque, then the kit's LikeButton (the primary button's text).
    for (const text of ["love-foreground", "love-muted-foreground", "primary-foreground"]) expect(contrast(culture[text]!, culture.love!), text).toBeGreaterThanOrEqual(4.5);
    // The button under the pointer: the love fill at 90% over the card.
    expect(contrast(culture["primary-foreground"]!, over(culture.love!, 0.9, parse(culture.card!)))).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(versions)("Culture's status words, tabs and Part squares in %s", (scheme, tokens) => {
  const worn = wornTokens(scheme, tokens);

  it.each(["success", "warning"])("keep %s, left as Lifeline's, at 4.5:1 or more on the page and on a card", (tone) => {
    for (const fill of ["background", "card"]) expect(contrast(worn[tone]!, worn[fill]!), fill).toBeGreaterThanOrEqual(4.5);
  });

  // An unchosen tab or toggle's words (Tabs, ToggleGroup): the muted ink in dark,
  // a share of the ink in light (60% in Lifeline's theme).
  const idle = scheme === "dark" ? parse(worn["muted-foreground"]!) : over(worn.foreground!, parseFloat(worn["idle-text-strength"]!) / 100, parse(worn.muted!));

  it("keep an unchosen tab's words at 4.5:1 or more on the tabs' fill", () => {
    expect(wornTokens("light")["idle-text-strength"]).toBe("60%");
    expect(contrast(idle, worn.muted!)).toBeGreaterThanOrEqual(4.5);
  });

  it("keep a shelf tab's count, set back from its label, at 4.5:1 or more on the tabs' fill (today's 60% in Lifeline's theme)", () => {
    expect(wornTokens("dark")["count-opacity"]).toBe("60%");
    const share = parseFloat(worn["count-opacity"]!) / 100;
    expect(contrast(over(idle, share, parse(worn.muted!)), worn.muted!)).toBeGreaterThanOrEqual(4.5);
  });

  it("keep the muted words of what is set back (`faded-*`) at 4.5:1 or more in light, and as they are in dark", () => {
    if (scheme === "dark") return expect(worn["faded-muted-foreground"]).toBe(worn["muted-foreground"]);
    const floor = parseFloat(worn["fade-floor"]!) / 100;
    const page = parse(worn.background!);
    for (const under of [page, parse(worn.card!), over(worn.accent!, 0.5, page)])
      expect(contrast(over(over(worn["faded-muted-foreground"]!, 1, under), floor, page), over(under, floor, page))).toBeGreaterThanOrEqual(4.5);
  });

  it("keep the number of a Part read with no date, on a share of the read fill (60% in Lifeline's theme), at 4.5:1 or more", () => {
    expect(wornTokens("dark")["undated-part-strength"]).toBe("60%");
    const share = parseFloat(worn["undated-part-strength"]!) / 100;
    for (const under of ["background", "card", "popover"]) expect(contrast(worn["part-read-foreground"]!, over(worn["part-read"]!, share, parse(worn[under]!))), under).toBeGreaterThanOrEqual(4.5);
  });
});

/** The kit's tokens (globals.css). */
const kitCss = readFileSync(fileURLToPath(new URL("../../../../packages/ui/src/styles/globals.css", import.meta.url)), "utf8");

/** Every token an area wears in `scheme`, with a theme's own values over the kit's. */
const wornTokens = (scheme: "light" | "dark", own: Record<string, string> = {}) => kitWornTokens(kitCss, scheme, own);

// The stage (ADR 0140) lays the work's cover, blurred, under a layer of the theme's
// colour and strength. Whatever the cover, from all white to all black, every text on
// it reads at 4.5:1 or more (WCAG 1.4.3), and the bar under the chosen work at 3:1
// (WCAG 1.4.11). Without a cover the layer lies over the page's background.
describe.each([
  ["Lifeline's theme, light", "light", {}],
  ["Lifeline's theme, dark", "dark", {}],
  ["Culture's theme, dark", "dark", CULTURE_THEME.dark],
  ["Culture's theme, light", "light", light],
] as const)("the stage in %s", (_name, scheme, own) => {
  const t = wornTokens(scheme, own);
  const strength = parseFloat(t["stage-layer-strength"]!) / 100;
  const covers = [
    ["an all-white cover", "#ffffff"],
    // The palest the dimming leaves alone.
    ["a pale grey cover", "#b3b3b3"],
    ["an all-black cover", "#000000"],
    ["no cover", t.background!],
  ] as const;

  it.each(covers)("keeps every text at 4.5:1 or more over %s", (_cover, cover) => {
    const ground = over(t["stage-layer"]!, strength, dimmed(cover, t["stage-pale-dim"]!));
    // Its second lines (since when, maker and year, the artwork's place).
    expect(contrast(t["stage-muted-foreground"]!, ground), "second lines").toBeGreaterThanOrEqual(4.5);
    // Its title and progress.
    expect(contrast(t.foreground!, ground), "title").toBeGreaterThanOrEqual(4.5);
    // Its outline buttons (Finish, ⋯, the fold): the background, or 30% of the input colour in dark.
    const button = scheme === "dark" ? over(t["stage-control"]!, 0.3, ground) : parse(t.background!);
    expect(contrast(t.foreground!, button), "outline buttons").toBeGreaterThanOrEqual(4.5);
    // The deck's Tracks, on the stage itself where the deck has no body.
    const deck = t.deck === "transparent" ? ground : parse(t.deck!);
    for (const text of ["deck-foreground", "deck-muted-foreground"]) expect(contrast(t[text]!, deck), text).toBeGreaterThanOrEqual(4.5);
    // Culture's dark outline buttons' edge.
    if (scheme === "dark" && "stage-control" in own) expect(contrast(t["stage-control"]!, ground), "a button's edge").toBeGreaterThanOrEqual(3);
    // The bar under the strip's chosen work.
    expect(contrast(t["stage-current"]!, ground), "the chosen work's bar").toBeGreaterThanOrEqual(3);
  });
});

/** What `stage-pale-dim` (globals.css) leaves of a cover's flat colour: its inverted grey, brightened, multiplied over it at `share`. */
const paleDim = /@utility stage-pale-dim \{\s*filter: [^;]*grayscale\(1\) invert\(1\) brightness\(([\d.]+)\);\s*mix-blend-mode: multiply;\s*opacity: var\(--stage-pale-dim\);/.exec(kitCss);
function dimmed(cover: string, share: string) {
  const { rgb, alpha } = parse(cover);
  const grey = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  const left = 1 - (parseFloat(share) / 100) * (1 - Math.min(1, Number(paleDim![1]) * (1 - grey)));
  return { rgb: rgb.map((c) => c * left) as typeof rgb, alpha };
}

describe("a pale cover on the stage", () => {
  const ground = (cover: string) => over(CULTURE_THEME.dark["stage-layer"]!, 0.7, dimmed(cover, CULTURE_THEME.dark["stage-pale-dim"]!));

  it("stays dark in Culture's dark, and a coloured cover keeps its colour", () => {
    expect(Math.max(...ground("#ffffff").rgb)).toBeLessThan(0.21);
    for (const cover of ["#e8b04a", "#1f5f49", "#4c8fe6"]) dimmed(cover, CULTURE_THEME.dark["stage-pale-dim"]!).rgb.forEach((c, i) => expect(c).toBeCloseTo(parse(cover).rgb[i]!, 1));
  });

  it("is dimmed in no other version", () => {
    for (const t of [wornTokens("light"), wornTokens("dark"), light]) expect(t["stage-pale-dim"]).toBe("0%");
  });
});

describe("the stage's layer", () => {
  it("is today's 90% of the background in Lifeline's theme, 70% of near-black in Culture's dark and 80% of pale grey in its light", () => {
    expect(wornTokens("light")).toMatchObject({ "stage-layer": "oklch(1 0 0)", "stage-layer-strength": "90%" });
    expect(wornTokens("dark")).toMatchObject({ "stage-layer": "oklch(0.145 0 0)", "stage-layer-strength": "90%" });
    expect(CULTURE_THEME.dark).toMatchObject({ "stage-layer": "#0c0d10", "stage-layer-strength": "70%", "stage-muted-foreground": "#d3d4d9" });
    expect(light).toMatchObject({ "stage-layer": "#f6f7f8", "stage-layer-strength": "80%", "stage-muted-foreground": "#3f434d" });
  });
});
