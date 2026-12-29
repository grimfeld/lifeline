import { registerTheme, themeById, type Theme } from "@lifeline/core";

/** The colours that differ between Culture's dark and light versions: the spec's table. */
type Palette = {
  /** The page. */
  page: string;
  /** Cards, menus and Culture's list of places. */
  panel: string;
  /** Quiet fills and current rows. */
  raise: string;
  /** The text, on the page and on every fill. */
  ink: string;
  /** Second lines. */
  mute: string;
  /** Lines and Card edges. */
  line: string;
  /** Control edges. */
  control: string;
  /** The main button and focus. */
  accent: string;
  /** The text on it. */
  onAccent: string;
  destructive: string;
  /** The heart. */
  love: string;
  /** The words on a pressed Liked chip, and its count. */
  onLove: string;
  /** The stars. */
  star: string;
};

/** Every kit token a palette decides, in either version. */
const colours = (c: Palette): Record<string, string> => ({
  background: c.page,
  foreground: c.ink,
  card: c.panel,
  "card-foreground": c.ink,
  popover: c.panel,
  "popover-foreground": c.ink,
  primary: c.accent,
  "primary-foreground": c.onAccent,
  secondary: c.raise,
  "secondary-foreground": c.ink,
  muted: c.raise,
  "muted-foreground": c.mute,
  // In what is set back (`faded-*`) too: this grey still reads at 4.5:1 there.
  "faded-muted-foreground": c.mute,
  accent: c.raise,
  "accent-foreground": c.ink,
  destructive: c.destructive,
  border: c.line,
  input: c.control,
  ring: c.accent,
  sidebar: c.panel,
  "sidebar-foreground": c.ink,
  "sidebar-accent": c.raise,
  "sidebar-accent-foreground": c.ink,
  "sidebar-muted-foreground": c.mute,
  "sidebar-border": c.line,
  "sidebar-ring": c.accent,
  // The Marks: the heart and the stars.
  love: c.love,
  "love-soft": c.love,
  "love-tile": c.love,
  "love-foreground": c.onLove,
  "love-muted-foreground": c.onLove,
  star: c.star,
  "star-hover": c.star,
  "star-glance": c.star,
  "star-tile": c.star,
  // The Tracks beside the deck, in the page's ink.
  "deck-foreground": c.ink,
  // The small button on a plank: quiet, so the stage's stays the one in the accent.
  "plank-button": c.panel,
  "plank-button-foreground": c.ink,
  "plank-button-edge": c.control,
});

/** What both versions share: the drawn objects, the fonts and the titles. */
const SHARED: Record<string, string> = {
  // The drawn objects (the spec's second table, the same in dark and light). Where
  // the design takes a colour from the cover (the record's label, the poster's and
  // the screen's glow), Lifeline's value stays: the app reads no colour from a cover.
  // The poster's glow is a deeper amber in light, to show on the pale page.
  "book-page": "#f4eddd",
  "book-page-line": "#c9bfa8",
  "book-spine-shade": "#00000033",
  "book-spine-light": "#ffffff33",
  paper: "#f6f0e2",
  "paper-foreground": "#2a241a",
  "paper-line": "#d8ccb2",
  "book-fold": "#6b5a3c66",
  "poster-frame": "#1a1b20",
  "poster-rim": "#6b6f7a",
  "poster-glow-size": "22px",
  "poster-strip": "#6b6f7a",
  "poster-strip-fill": "#ffcf4a",
  "screen-bezel": "#08090b",
  "screen-bar": "#08090b",
  "screen-foreground": "#f3f2ee",
  "screen-watched": "#ffcf4a",
  "screen-watched-foreground": "#1a1300",
  "record-disc": "#0c0d10",
  "record-groove": "#1b1c21",
  "record-groove-light": "#2c2e35",
  // No body: the record on its plinth, and its Tracks printed on the stage.
  deck: "transparent",
  "deck-shadow": "none",
  "deck-platter": "#d9d5cc",
  "deck-platter-end": "#b3aea2",
  "deck-record": "#17181c",
  "deck-groove": "#26282e",
  "deck-arm": "#f4f2ec",
  case: "#39435c",
  "case-rim": "#6f7c99",
  handheld: "#3c4152",
  "handheld-end": "#2a2e3b",
  "handheld-bezel": "#101218",
  "handheld-pad": "#14161d",
  "handheld-key": "#e0563f",
  "handheld-key-2": "#f0b33c",
  "font-sans": "'Instrument Sans Variable', ui-sans-serif, system-ui, sans-serif",
  "font-heading": "'Bricolage Grotesque Variable', ui-sans-serif, system-ui, sans-serif",
  // Titles: Bricolage at 700, 32px at the top of a page whichever its size on
  // Lifeline's; on the stage 38px, 54px from 1200px wide, 28px on a phone.
  "title-weight": "700",
  "page-title-size": "2rem",
  "page-title-leading": "1.2",
  "page-title-lg-size": "2rem",
  "page-title-lg-leading": "1.2",
  "page-title-sm-size": "2rem",
  "page-title-sm-leading": "1.2",
  "stage-title-size": "2.375rem",
  "stage-title-size-narrow": "1.75rem",
  "stage-title-size-wide": "3.375rem",
  "stage-title-leading": "1.1",
};

/**
 * Culture's own theme (ADR 0143, #849, #851): near-black with a lime accent, or in
 * light pale grey with a black one, Instrument Sans for text and Bricolage
 * Grotesque for titles, from the Instruments design. Culture wears it once a
 * person chooses it in Culture's Settings; no other Module can. It follows
 * Lifeline's light or dark. What the design leaves out (success, warning, the
 * charts) keeps Lifeline's value. A new kit token gets Culture's value here: in
 * `colours` or each version when light and dark differ, in `SHARED` when not.
 */
export const CULTURE_THEME: Theme = {
  id: "culture",
  name: "Culture",
  light: {
    ...SHARED,
    ...colours({
      page: "#f4f5f6",
      panel: "#ffffff",
      raise: "#e9ebee",
      ink: "#16181d",
      mute: "#555a66",
      line: "#dfe2e6",
      control: "#b4b9c2",
      accent: "#16181d",
      onAccent: "#ffffff",
      destructive: "#b3261e",
      love: "#cc2f3a",
      onLove: "#ffffff",
      star: "#8a5200",
    }),
    // An artwork's frame and the wall behind today's artwork.
    "frame-mat": "#ffffff",
    frame: "#b4b9c2",
    wall: "#eceef0",
    // The stage (#861): pale, and thick enough for its second lines to keep 4.5:1
    // over a black cover under it.
    "stage-layer": "#f6f7f8",
    "stage-layer-strength": "80%",
    "stage-muted-foreground": "#3f434d",
    "stage-pale-dim": "0%",
    "stage-control": "#b4b9c2",
    "deck-muted-foreground": "#3f434d",
    // Read, or heard: the design's pale green.
    "part-read": "#cdd8a0",
    "part-read-foreground": "#1d2409",
    "deck-heard": "#cdd8a0",
    "deck-heard-foreground": "#1d2409",
    // The light round a poster: amber deep enough to show on a pale page.
    "poster-glow": "#a8650066",
    // What is current: the bar under the strip's chosen work.
    "stage-current": "#425a00",
    // A shelf tab's count: set back any further it reads under 4.5:1 here.
    "count-opacity": "90%",
    // The number of a Part read with no date: at 60% it reads under 4.5:1 here.
    "undated-part-strength": "65%",
    // A missing cover's tile.
    "cover-missing": "#e7e9ec",
    // A hairline round a shelved cover: a white one would lose its edge on this page.
    "cover-edge": "#16181d40",
    // An unchosen tab's words: at Lifeline's 60% of the ink they read under 4.5:1 on this quiet fill.
    "idle-text-strength": "70%",
    // The Nightstand's plank.
    "plank-nightstand": "#b98d5e",
  },
  dark: {
    ...SHARED,
    ...colours({
      page: "#121316",
      panel: "#1c1e23",
      raise: "#282b31",
      ink: "#f3f2ee",
      mute: "#b0b2ba",
      line: "#2d3037",
      control: "#474b55",
      accent: "#d9f253",
      onAccent: "#14170a",
      destructive: "#ff9c8f",
      love: "#ff6b6b",
      // Dark words on a pressed Liked chip: white on this red is under 3:1.
      onLove: "#14170a",
      star: "#ffc53d",
    }),
    "frame-mat": "#2e3036",
    frame: "#4a4d55",
    wall: "#1b1d22",
    // A thinner layer than Lifeline's 90%, so the cover's colour shows, with second
    // lines light enough to keep 4.5:1 over a white cover under it.
    "stage-layer": "#0c0d10",
    "stage-layer-strength": "70%",
    "stage-muted-foreground": "#d3d4d9",
    // A pale cover is dimmed first: under so thin a layer it would turn the stage mid-grey.
    "stage-pale-dim": "46%",
    // Lighter than the page's control edge, to keep 3:1 over the palest cover.
    "stage-control": "#8a8e99",
    "deck-muted-foreground": "#d3d4d9",
    // Read, or heard: the design's grey.
    "part-read": "#565b67",
    "part-read-foreground": "#ffffff",
    "deck-heard": "#565b67",
    "deck-heard-foreground": "#ffffff",
    "poster-glow": "oklch(0.85 0.1 85 / 0.25)",
    "stage-current": "#d9f253",
    // At Lifeline's 60% the count reads under 4.5:1 here.
    "count-opacity": "85%",
    "undated-part-strength": "60%",
    "cover-missing": "#26292f",
    "cover-edge": "transparent",
    "idle-text-strength": "60%",
    "plank-nightstand": "#6b4c30",
  },
  // Self-hosted, weight axis only, loaded the first time a place wears the theme.
  fonts: () =>
    Promise.all([import("@fontsource-variable/instrument-sans/wght.css"), import("@fontsource-variable/bricolage-grotesque/wght.css")]),
};

// Registered once, when Culture's shell is loaded (a reloaded module finds it there already).
if (!themeById(CULTURE_THEME.id)) registerTheme(CULTURE_THEME);
