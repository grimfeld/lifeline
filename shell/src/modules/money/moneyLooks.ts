import { LIFELINE_THEME, registerTheme, themeById, type Theme } from "@lifeline/core";

/** The colours that differ between a look's dark and light versions: spec #953's table. */
type Palette = {
  /** The page. */
  background: string;
  /** Cards and menus. */
  panel: string;
  /** Quiet fills and the current row. */
  raise: string;
  /** The text, on the page and on every fill. */
  ink: string;
  /** Second lines, and the charts' ticks. */
  mute: string;
  /** Lines and Card edges. */
  line: string;
  /** Control edges. */
  control: string;
  /** The main button and focus, and the text on it: an Allowance ready to take an amount wears them too. */
  accent: string;
  onAccent: string;
  success: string;
  destructive: string;
  warning: string;
  /** The list of places, its text, and the current row with the text on it. */
  rail: string;
  railInk: string;
  railOn: string;
  railOnInk: string;
  /** The focus ring on the list of places. */
  railRing: string;
  /** The pad, its text, a key, and its main button with the text on it. */
  pad: string;
  padInk: string;
  padKey: string;
  padButton: string;
  padButtonInk: string;
  /** What else the pad holds: its muted ink, control edges and focus ring. */
  padMute: string;
  padEdge: string;
  padRing: string;
};

/** Every kit token a palette decides, in either version. What a look leaves out keeps Lifeline's value. */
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
  "faded-muted-foreground": c.mute,
  "editor-placeholder": c.mute,
  "chart-muted": c.mute,
  accent: c.raise,
  "accent-foreground": c.ink,
  success: c.success,
  destructive: c.destructive,
  warning: c.warning,
  border: c.line,
  input: c.control,
  ring: c.accent,
  sidebar: c.rail,
  "sidebar-foreground": c.railInk,
  "sidebar-muted-foreground": c.railInk,
  "sidebar-accent": c.railOn,
  "sidebar-accent-foreground": c.railOnInk,
  "sidebar-accent-muted-foreground": c.railOnInk,
  "sidebar-ring": c.railRing,
  pad: c.pad,
  "pad-foreground": c.padInk,
  "pad-key": c.padKey,
  "pad-button": c.padButton,
  "pad-button-foreground": c.padButtonInk,
  "pad-muted-foreground": c.padMute,
  "pad-input": c.padEdge,
  "pad-ring": c.padRing,
});

/**
 * How every look draws the list of places, which may be a colour of its own: a
 * Window's bar takes the card's, the Phone dock's row of places the list's, and
 * the list's focus ring the sidebar's. Rings and faint figures are drawn whole,
 * to keep 3:1 and 4.5:1.
 */
const SHARED: Record<string, string> = {
  "window-bar": "var(--card)",
  "places-row": "var(--sidebar)",
  "places-hover": "10%",
  "places-focus": "var(--sidebar-ring)",
  "places-focus-share": "100%",
  "places-scrollbar": "var(--sidebar-muted-foreground)",
  "focus-share": "100%",
  "control-focus-share": "100%",
  "focus-share-danger": "100%",
  "faint-strength": "100%",
};

const PRO: Record<string, string> = {
  ...SHARED,
  "font-sans": "'Inter Variable', ui-sans-serif, system-ui, sans-serif",
  "font-heading": "'IBM Plex Serif', Georgia, serif",
  "font-amount": "'IBM Plex Mono', ui-monospace, monospace",
  "title-weight": "600",
  "card-title-weight": "600",
  radius: "0.125rem",
  "radius-card": "2px",
  // A red button under the pointer in dark: at Lifeline's 30% tint its words read under 4.5:1.
  "destructive-fill-hover": "22%",
};

/**
 * Money's Pro look (spec #953, ADR 0143): paper and a green list of places, in
 * dark slate with brass; Inter, IBM Plex Serif titles, IBM Plex Mono amounts,
 * square corners. Money wears it once a person chooses it in Money's Settings.
 * Data only. It follows Lifeline's light or dark.
 */
export const PRO_THEME: Theme = {
  id: "money-pro",
  name: "Pro",
  light: {
    ...PRO,
    ...colours({
      background: "#f4f1e8",
      panel: "#faf8f2",
      raise: "#ebe6d5",
      ink: "#2a3630",
      mute: "#55625a",
      line: "#cfd3c8",
      control: "#7d8a81",
      accent: "#1f5c43",
      onAccent: "#faf8f2",
      success: "#1f5c43",
      destructive: "#a3271a",
      warning: "#7a5200",
      rail: "#1f5c43",
      railInk: "#d9e6db",
      railOn: "#f4f1e8",
      railOnInk: "#2a3630",
      // The table's ring is the list's own green.
      railRing: "#f4f1e8",
      pad: "#1f5c43",
      padInk: "#f4f1e8",
      padKey: "#2d6b51",
      padButton: "#f4f1e8",
      padButtonInk: "#1f5c43",
      // The table's muted ink, control edge and ring do not read on the green pad.
      padMute: "#d9e6db",
      padEdge: "#a9c2b4",
      padRing: "#f4f1e8",
    }),
    // The second lines of what is set back (an archived Account): darker, to keep 4.5:1 faded.
    "faded-muted-foreground": "#515d56",
    // An unchosen tab's words, and its count: at Lifeline's 60% of the ink they read under 4.5:1 here.
    "idle-text-strength": "75%",
    "count-opacity": "95%",
  },
  dark: {
    ...PRO,
    "idle-text-strength": "60%",
    // A tab's count: at Lifeline's 60% it reads under 4.5:1 here.
    "count-opacity": "85%",
    ...colours({
      background: "#181c20",
      panel: "#1e2328",
      raise: "#282e34",
      ink: "#cdc9be",
      mute: "#a1a9a2",
      line: "#313940",
      control: "#727c84",
      accent: "#bfab78",
      onAccent: "#181c20",
      success: "#74c79a",
      destructive: "#e8988a",
      warning: "#d9b25f",
      rail: "#121518",
      railInk: "#a9b0a9",
      railOn: "#cdc9be",
      railOnInk: "#181c20",
      railRing: "#bfab78",
      pad: "#121518",
      padInk: "#cdc9be",
      padKey: "#282e34",
      padButton: "#bfab78",
      padButtonInk: "#181c20",
      padMute: "#a1a9a2",
      padEdge: "#727c84",
      padRing: "#bfab78",
    }),
  },
  // Self-hosted, loaded the first time a place wears the look.
  fonts: () =>
    Promise.all([
      import("@fontsource-variable/inter/wght.css"),
      import("@fontsource/ibm-plex-serif/600.css"),
      import("@fontsource/ibm-plex-mono/400.css"),
      import("@fontsource/ibm-plex-mono/500.css"),
      import("@fontsource/ibm-plex-mono/600.css"),
    ]),
};

const PLAY: Record<string, string> = {
  ...SHARED,
  "font-sans": "'Figtree Variable', ui-sans-serif, system-ui, sans-serif",
  "font-heading": "'Bricolage Grotesque Variable', ui-sans-serif, system-ui, sans-serif",
  "font-amount": "'Bricolage Grotesque Variable', ui-sans-serif, system-ui, sans-serif",
  "title-weight": "800",
  "card-title-weight": "800",
  radius: "0.75rem",
  "radius-card": "18px",
  // A field's fill in dark: at Lifeline's 30% the placeholder on it reads under 4.5:1 on a Card.
  "control-fill": "22%",
  // A red button under the pointer in dark: at Lifeline's 30% tint its words read under 4.5:1.
  "destructive-fill-hover": "19%",
};

/**
 * Money's Play look (spec #953, ADR 0143): cream and violet, in warm dark with
 * amber; Figtree, Bricolage Grotesque titles and amounts, round corners. Worn
 * as Pro is. Data only. It follows Lifeline's light or dark.
 */
export const PLAY_THEME: Theme = {
  id: "money-play",
  name: "Play",
  light: {
    ...PLAY,
    ...colours({
      background: "#fff7e8",
      panel: "#fffdf8",
      raise: "#ffecc8",
      ink: "#3a342d",
      mute: "#645b50",
      line: "#ead9b6",
      control: "#8c7b62",
      accent: "#5439e0",
      onAccent: "#fffdf8",
      success: "#0a7046",
      destructive: "#ac2f19",
      warning: "#7a4b00",
      rail: "#ffecc8",
      railInk: "#3a342d",
      railOn: "#3a342d",
      railOnInk: "#fff7e8",
      railRing: "#5439e0",
      pad: "#ffecc8",
      padInk: "#3a342d",
      padKey: "#fffdf8",
      padButton: "#5439e0",
      padButtonInk: "#fffdf8",
      padMute: "#645b50",
      padEdge: "#8c7b62",
      padRing: "#5439e0",
    }),
    // An unchosen tab's words, and its count: at Lifeline's 60% of the ink they read under 4.5:1 here.
    "idle-text-strength": "75%",
    "count-opacity": "95%",
  },
  dark: {
    ...PLAY,
    "idle-text-strength": "60%",
    // A tab's count: at Lifeline's 60% it reads under 4.5:1 here.
    "count-opacity": "95%",
    ...colours({
      background: "#23211e",
      panel: "#2c2a26",
      raise: "#3a3731",
      ink: "#d9d2c5",
      mute: "#b0a799",
      line: "#403c35",
      control: "#857c6d",
      accent: "#e8c36a",
      onAccent: "#23211e",
      success: "#7fd1a6",
      destructive: "#ee9a8b",
      warning: "#e8c36a",
      rail: "#3a3731",
      railInk: "#d9d2c5",
      railOn: "#d9d2c5",
      railOnInk: "#23211e",
      railRing: "#e8c36a",
      pad: "#3a3731",
      padInk: "#d9d2c5",
      padKey: "#2c2a26",
      padButton: "#e8c36a",
      padButtonInk: "#23211e",
      // The table's muted ink and control edge fall short on the warm pad.
      padMute: "#bcb4a8",
      padEdge: "#887f70",
      padRing: "#e8c36a",
    }),
  },
  // Self-hosted, loaded the first time a place wears the look.
  fonts: () => Promise.all([import("@fontsource-variable/figtree/wght.css"), import("@fontsource-variable/bricolage-grotesque/wght.css")]),
};

/** The looks Money's Settings offer, Lifeline's first: another look is one entry here. */
export const MONEY_LOOKS: readonly { theme: Theme; label: string; blurb: string }[] = [
  { theme: LIFELINE_THEME, label: "Lifeline's theme", blurb: "Money looks like the rest of Lifeline." },
  { theme: PRO_THEME, label: "Pro", blurb: "Paper, square corners and figures in a fixed width, in Money and what opens from it. Light or dark, as Lifeline is." },
  { theme: PLAY_THEME, label: "Play", blurb: "Warm colours, round corners and heavy titles, in Money and what opens from it. Light or dark, as Lifeline is." },
];

// Registered once, when Money's shell is loaded (a reloaded module finds them there already).
for (const { theme } of MONEY_LOOKS) if (!themeById(theme.id)) registerTheme(theme);
