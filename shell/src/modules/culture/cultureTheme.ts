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
    // The stage (#861): a thinner layer than Lifeline's 90%, so the cover's colour
    // shows, with second lines light enough to keep 4.5:1 over a white cover under it.
    "stage-layer": "#0c0d10",
    "stage-layer-strength": "70%",
    "stage-muted-foreground": "#d3d4d9",
    // What is current: the bar under the strip's chosen work.
    "stage-current": ACCENT,
    // The Marks: the heart and the stars, with dark words on a pressed Liked chip
    // (white on this red is under 3:1).
    love: "#ff6b6b",
    "love-soft": "#ff6b6b",
    "love-tile": "#ff6b6b",
    "love-foreground": "#14170a",
    "love-muted-foreground": "#14170a",
    star: "#ffc53d",
    "star-hover": "#ffc53d",
    "star-glance": "#ffc53d",
    "star-tile": "#ffc53d",
    // A shelf tab's count: at Lifeline's 60% it reads under 4.5:1 here.
    "count-opacity": "85%",
    // A missing cover's tile.
    "cover-missing": "#26292f",
    // The planks: the Nightstand's, the Library's shelves', and any other shelf's.
    "plank-nightstand": "#6b4c30",
    "plank-library": "#5a4027",
    plank: "#2a2d34",
    // The drawn objects (the spec's second table, the same in dark and light). Where
    // the design takes a colour from the cover (the record's label, the poster's and
    // the screen's glow), Lifeline's value stays: the app reads no colour from a cover.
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
    "screen-foreground": INK,
    "record-disc": "#0c0d10",
    "record-groove": "#1b1c21",
    "record-groove-light": "#2c2e35",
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
  },
  // Self-hosted, weight axis only, loaded the first time a place wears the theme.
  fonts: () =>
    Promise.all([import("@fontsource-variable/instrument-sans/wght.css"), import("@fontsource-variable/bricolage-grotesque/wght.css")]),
};

// Registered once, when Culture's shell is loaded (a reloaded module finds it there already).
if (!themeById(CULTURE_THEME.id)) registerTheme(CULTURE_THEME);
