import { registerTheme, themeById, type Theme } from "@lifeline/core";

/** The text on Culture's fills: the design's ink. */
const INK = "#f3f2ee";
/** Culture's cards, menus and list of places. */
const PANEL = "#1c1e23";
/** Its quiet fills and current rows. */
const RAISE = "#282b31";
/** Its lines and Card edges. */
const LINE = "#2d3037";
/** Its accent: the main button and focus. */
const ACCENT = "#d9f253";

/**
 * Culture's own theme (ADR 0143, #849): near-black with a lime accent, Instrument
 * Sans for text and Bricolage Grotesque for titles, from the Instruments design.
 * Culture wears it once a person chooses it in Culture's Settings; no other
 * Module can. It has no light version yet, so it is worn dark whatever Lifeline's
 * light or dark. What the design leaves out (success, warning, the charts) keeps
 * Lifeline's value. A new kit token gets Culture's value here, as one more entry.
 */
export const CULTURE_THEME: Theme = {
  id: "culture",
  name: "Culture",
  dark: {
    background: "#121316",
    foreground: INK,
    card: PANEL,
    "card-foreground": INK,
    popover: PANEL,
    "popover-foreground": INK,
    primary: ACCENT,
    "primary-foreground": "#14170a",
    secondary: RAISE,
    "secondary-foreground": INK,
    muted: RAISE,
    "muted-foreground": "#b0b2ba",
    accent: RAISE,
    "accent-foreground": INK,
    destructive: "#ff9c8f",
    border: LINE,
    input: "#474b55",
    ring: ACCENT,
    sidebar: PANEL,
    "sidebar-foreground": INK,
    "sidebar-accent": RAISE,
    "sidebar-accent-foreground": INK,
    "sidebar-border": LINE,
    "sidebar-ring": ACCENT,
    // An artwork's frame and the wall behind today's artwork.
    "frame-mat": "#2e3036",
    frame: "#4a4d55",
    wall: "#1b1d22",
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
  },
  // Self-hosted, weight axis only, loaded the first time a place wears the theme.
  fonts: () =>
    Promise.all([import("@fontsource-variable/instrument-sans/wght.css"), import("@fontsource-variable/bricolage-grotesque/wght.css")]),
};

// Registered once, when Culture's shell is loaded (a reloaded module finds it there already).
if (!themeById(CULTURE_THEME.id)) registerTheme(CULTURE_THEME);
