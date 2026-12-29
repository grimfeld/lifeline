import { registerTheme, themeById, type Theme } from "@lifeline/core";

/** The colours that differ between the Journal's dark and light versions: the spec's table. */
type Palette = {
  /** The Window, behind lists and Cards. */
  background: string;
  /** Cards, menus and Sheets. */
  panel: string;
  /** Quiet fills and the current row. */
  raise: string;
  ink: string;
  /** Second lines. */
  mute: string;
  /** Second lines of what is set back: a step stronger, so that faded it still reads. */
  faded: string;
  /** Lines and Card edges. */
  line: string;
  /** Control edges. */
  control: string;
  /** The main button and focus, and the text on it. */
  accent: string;
  onAccent: string;
  destructive: string;
  /** The list of places, its text and labels, and the current place with the text on it. */
  rail: string;
  railInk: string;
  railLabel: string;
  railOn: string;
  railOnInk: string;
  /** The sheet you write on, around it, its text and second lines, and links in text. */
  paper: string;
  desk: string;
  paperInk: string;
  paperMute: string;
  link: string;
  shade: string;
  /** The Moods, great to rough, and links to other Apps' pages. */
  green: string;
  aqua: string;
  yellow: string;
  orange: string;
  red: string;
  magenta: string;
  /** A Mood's name on its own colour, and what deepens that colour under it. */
  moodInk: string;
  moodDeepen: string;
};

/** Every kit token a palette decides, in either version. */
const colours = (c: Palette): Record<string, string> => ({
  background: c.background,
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
  "faded-muted-foreground": c.faded,
  accent: c.raise,
  "accent-foreground": c.ink,
  destructive: c.destructive,
  border: c.line,
  input: c.control,
  ring: c.accent,
  "editor-placeholder": c.mute,
  sidebar: c.rail,
  "sidebar-border": c.rail,
  "sidebar-foreground": c.railInk,
  "sidebar-muted-foreground": c.railLabel,
  "sidebar-accent": c.railOn,
  "sidebar-accent-foreground": c.railOnInk,
  "sidebar-ring": c.railOn,
  page: c.paper,
  "page-surround": c.desk,
  "page-foreground": c.paperInk,
  "page-muted-foreground": c.paperMute,
  link: c.link,
  "page-shadow": c.shade,
  "chart-green": c.green,
  "chart-aqua": c.aqua,
  "chart-yellow": c.yellow,
  "chart-orange": c.orange,
  "chart-red": c.red,
  "chart-magenta": c.magenta,
  "mood-ink": c.moodInk,
  "mood-deepen": c.moodDeepen,
});

/** What both versions share: the fonts, titles, reading type and corners, and how the list of places is drawn. */
const SHARED: Record<string, string> = {
  "font-heading": "'EB Garamond Variable', Georgia, serif",
  "font-reading": "'Literata Variable', Georgia, serif",
  "title-weight": "500",
  "page-title-size": "1.5rem",
  "page-title-lg-size": "1.75rem",
  "page-title-sm-size": "1.5rem",
  "day-title-size": "2.375rem",
  "day-title-size-narrow": "1.6875rem",
  "day-title-style": "italic",
  "reading-size": "1.09rem",
  "reading-size-phone": "1.09rem",
  "reading-size-read": "1.09rem",
  "reading-leading": "1.72",
  radius: "0.125rem",
  // The list of places is its own colour, not a card's: a Window's bar takes the
  // card's, and the Phone dock's row of places is drawn in the list's.
  "window-bar": "var(--card)",
  "places-row": "var(--sidebar)",
  "places-hover": "10%",
  "places-focus": "var(--sidebar-ring)",
  "places-focus-share": "100%",
  "places-scrollbar": "var(--sidebar-muted-foreground)",
  // What is set back, a day ahead too, stays at 4.5:1.
  "fade-floor": "90%",
  // An unchosen tab's words and its count, at 4.5:1 on the quiet fill.
  "idle-text-strength": "80%",
  "count-opacity": "95%",
  // A Day's Mood: under its number in Month, light enough to read it on; alone at
  // Year, whole, so the mark keeps 3:1.
  "mood-tint": "30%",
  "mood-shade": "100%",
  // The titles of a page's parts, and of a page a person names; a review's is set as a Day's date is.
  "part-title-font": "'EB Garamond Variable', Georgia, serif",
  "part-title-color": "var(--foreground)",
  "part-title-size": "1.625rem",
  "part-title-sm-size": "1.1875rem",
  "part-title-day-size": "1.4375rem",
  "doc-title-font": "'EB Garamond Variable', Georgia, serif",
  "doc-title-weight": "500",
  "doc-title-size": "1.5rem",
  "doc-title-size-md": "1.5rem",
  "doc-title-fill": "0%",
  "review-title-size": "1.6875rem",
  "review-title-size-md": "2.375rem",
  // Its control edge is opaque, so a field takes little of it in dark for a placeholder to read on.
  "control-fill": "10%",
  "control-fill-hover": "15%",
  "control-fill-disabled": "15%",
  // A focus ring drawn alone keeps 3:1.
  "focus-share": "100%",
  "focus-share-danger": "100%",
};

/**
 * The Journal's own theme (ADR 0143, #885): a sheet of paper on a desk, EB
 * Garamond titles, Literata to write and read in, the Day's date in italics, a
 * green list of places; in dark, slate with brass. The Journal wears it once a
 * person chooses it in the Journal's Settings. Data only. It follows Lifeline's
 * light or dark. What it leaves out keeps Lifeline's value.
 */
export const JOURNAL_THEME: Theme = {
  id: "journal",
  name: "Journal",
  light: {
    ...SHARED,
    ...colours({
      background: "#f4f1e8",
      panel: "#faf8f2",
      raise: "#ebe6d5",
      ink: "#2a3630",
      mute: "#5b685f",
      faded: "#47534b",
      line: "#cfd3c8",
      control: "#6f7b73",
      accent: "#1f5c43",
      onAccent: "#f4f1e8",
      destructive: "#a3271a",
      rail: "#1f5c43",
      railInk: "#d9e6db",
      railLabel: "#b9cfbf",
      railOn: "#f4f1e8",
      railOnInk: "#2a3630",
      paper: "#fcfaf4",
      desk: "#ece7d9",
      paperInk: "#2a2620",
      paperMute: "#665e52",
      link: "#2b4a74",
      shade: "0 1px 3px rgba(43,38,32,.12)",
      green: "#2f6a3a",
      aqua: "#5f8a43",
      yellow: "#8f7a26",
      orange: "#9a5420",
      red: "#9c2f1b",
      magenta: "#9a3f66",
      moodInk: "#ffffff",
      moodDeepen: "linear-gradient(#0000001f, #0000001f)",
    }),
  },
  dark: {
    ...SHARED,
    ...colours({
      background: "#181c20",
      panel: "#1e2328",
      raise: "#282e34",
      ink: "#cdc9be",
      mute: "#969e97",
      faded: "#a9b1aa",
      line: "#313940",
      control: "#7d8791",
      accent: "#bfab78",
      onAccent: "#181c20",
      destructive: "#e58f80",
      rail: "#121518",
      railInk: "#a9b0a9",
      railLabel: "#969e97",
      railOn: "#cdc9be",
      railOnInk: "#181c20",
      paper: "#21262c",
      desk: "#15191c",
      paperInk: "#ddd8cb",
      paperMute: "#a3a89f",
      link: "#a3c0e4",
      shade: "0 1px 3px rgba(0,0,0,.35)",
      green: "#6cc487",
      aqua: "#a3c77f",
      yellow: "#d8bf62",
      orange: "#dd9560",
      red: "#dc7360",
      magenta: "#e58ab0",
      moodInk: "#181c20",
      moodDeepen: "none",
    }),
  },
  // Self-hosted, weight axis only, upright and italic, loaded the first time a place wears the theme.
  fonts: () =>
    Promise.all([
      import("@fontsource-variable/eb-garamond/wght.css"),
      import("@fontsource-variable/eb-garamond/wght-italic.css"),
      import("@fontsource-variable/literata/wght.css"),
      import("@fontsource-variable/literata/wght-italic.css"),
    ]),
};

// Registered once, when the Journal's shell is loaded (a reloaded module finds it there already).
if (!themeById(JOURNAL_THEME.id)) registerTheme(JOURNAL_THEME);
