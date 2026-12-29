import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { themeById } from "@lifeline/core";
import { contrast, over, parse, wornTokens, type Rgba } from "@lifeline/ui/src/styles/contrast";
import { JOURNAL_THEME } from "./journalTheme";

const kitCss = readFileSync(fileURLToPath(new URL("../../../../packages/ui/src/styles/globals.css", import.meta.url)), "utf8");
const light: Record<string, string> = JOURNAL_THEME.light ?? {};
const schemes = ["dark", "light"] as const;
const own = (scheme: "dark" | "light") => (scheme === "dark" ? JOURNAL_THEME.dark : light);

/** Every token the Journal wears in `scheme`, each `var()` in it followed. */
function worn(scheme: "dark" | "light") {
  const t = wornTokens(kitCss, scheme, own(scheme));
  const value = (v: string): string => v.replace(/var\(--([\w-]+)\)/g, (_, of: string) => value(t[of]!));
  return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, value(v)]));
}

describe("the Journal's theme", () => {
  it("is registered as Journal, with a light and a dark version that set the same tokens", () => {
    expect(themeById("journal")).toBe(JOURNAL_THEME);
    expect(JOURNAL_THEME.name).toBe("Journal");
    expect(Object.keys(light).sort()).toEqual(Object.keys(JOURNAL_THEME.dark).sort());
  });

  it("wears the spec's dark colours", () => {
    expect(JOURNAL_THEME.dark).toMatchObject({
      background: "#181c20",
      card: "#1e2328",
      popover: "#1e2328",
      muted: "#282e34",
      accent: "#282e34",
      secondary: "#282e34",
      foreground: "#cdc9be",
      "card-foreground": "#cdc9be",
      "muted-foreground": "#969e97",
      border: "#313940",
      input: "#7d8791",
      primary: "#bfab78",
      ring: "#bfab78",
      "primary-foreground": "#181c20",
      destructive: "#e58f80",
      sidebar: "#121518",
      "sidebar-border": "#121518",
      "sidebar-foreground": "#a9b0a9",
      "sidebar-muted-foreground": "#969e97",
      "sidebar-accent": "#cdc9be",
      "sidebar-ring": "#cdc9be",
      "sidebar-accent-foreground": "#181c20",
      page: "#21262c",
      "page-surround": "#15191c",
      "page-foreground": "#ddd8cb",
      "page-muted-foreground": "#a3a89f",
      link: "#a3c0e4",
      "page-shadow": "0 1px 3px rgba(0,0,0,.35)",
      "chart-green": "#6cc487",
      "chart-aqua": "#a3c77f",
      "chart-yellow": "#d8bf62",
      "chart-orange": "#dd9560",
      "chart-red": "#dc7360",
      "chart-magenta": "#e58ab0",
    });
  });

  it("wears the spec's light colours", () => {
    expect(light).toMatchObject({
      background: "#f4f1e8",
      card: "#faf8f2",
      popover: "#faf8f2",
      muted: "#ebe6d5",
      accent: "#ebe6d5",
      secondary: "#ebe6d5",
      foreground: "#2a3630",
      "muted-foreground": "#5b685f",
      border: "#cfd3c8",
      input: "#6f7b73",
      primary: "#1f5c43",
      ring: "#1f5c43",
      "primary-foreground": "#f4f1e8",
      destructive: "#a3271a",
      sidebar: "#1f5c43",
      "sidebar-border": "#1f5c43",
      "sidebar-foreground": "#d9e6db",
      "sidebar-muted-foreground": "#b9cfbf",
      "sidebar-accent": "#f4f1e8",
      "sidebar-ring": "#f4f1e8",
      "sidebar-accent-foreground": "#2a3630",
      page: "#fcfaf4",
      "page-surround": "#ece7d9",
      "page-foreground": "#2a2620",
      "page-muted-foreground": "#665e52",
      link: "#2b4a74",
      "page-shadow": "0 1px 3px rgba(43,38,32,.12)",
      "chart-green": "#2f6a3a",
      "chart-aqua": "#5f8a43",
      "chart-yellow": "#8f7a26",
      "chart-orange": "#9a5420",
      "chart-red": "#9c2f1b",
      "chart-magenta": "#9a3f66",
    });
  });

  it.each(schemes)("sets the spec's type, titles and corners in %s", (scheme) => {
    expect(own(scheme)).toMatchObject({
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
      // A month's, a picked Day's, a Sheet's and a review's titles too.
      "part-title-font": "'EB Garamond Variable', Georgia, serif",
      "part-title-size": "1.625rem",
      "part-title-sm-size": "1.1875rem",
      "part-title-day-size": "1.4375rem",
      "doc-title-font": "'EB Garamond Variable', Georgia, serif",
      "doc-title-weight": "500",
      "doc-title-size": "1.5rem",
      "doc-title-size-md": "1.5rem",
      // Written on the sheet, not in a box.
      "doc-title-fill": "0%",
      "review-title-size": "1.6875rem",
      "review-title-size-md": "2.375rem",
    });
    // Controls and lists keep Lifeline's font.
    expect(own(scheme)).not.toHaveProperty("font-sans");
    expect(JOURNAL_THEME.fonts).toBeTypeOf("function");
    // A phone zooms into a field under 16px.
    expect(parseFloat(own(scheme)["reading-size-phone"]!) * 16).toBeGreaterThanOrEqual(16);
  });
});

/** Where text and controls sit: the Window, cards and menus, the quiet fills, the sheet and around it. */
const fills = ["background", "card", "popover", "muted", "accent", "secondary", "page", "page-surround"];

describe.each(schemes)("the Journal's contrast in %s", (scheme) => {
  const t = worn(scheme);
  const at = (text: string, ground: Rgba | string) => contrast(t[text]!, typeof ground === "string" ? parse(t[ground]!) : ground);

  it.each([
    ["foreground", fills],
    ["muted-foreground", fills],
    ["primary", fills],
    ["link", fills],
    ["destructive", fills],
    ["success", ["background", "card", "popover", "page"]],
    ["warning", ["background", "card", "popover", "page"]],
    ["page-foreground", ["page", "page-surround"]],
    ["page-muted-foreground", ["page", "page-surround"]],
    ["editor-placeholder", ["page", "background", "card"]],
    ["chart-orange", ["background", "card", "page"]],
    ["chart-magenta", ["background", "card", "page"]],
    ["card-foreground", ["card"]],
    ["popover-foreground", ["popover"]],
    ["accent-foreground", ["accent"]],
    ["secondary-foreground", ["secondary"]],
    ["primary-foreground", ["primary"]],
    ["sidebar-foreground", ["sidebar"]],
    ["sidebar-accent-foreground", ["sidebar-accent"]],
    ["sidebar-muted-foreground", ["sidebar"]],
  ] as [string, string[]][])("keeps %s at 4.5:1 or more", (text, grounds) => {
    for (const ground of grounds) expect(at(text, ground), ground).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ["link", 0.1],
    ["chart-magenta", 0.12],
    ["muted-foreground", 0.06],
    ["destructive", 0.15],
  ] as const)("keeps %s at 4.5:1 or more on its own tint", (text, share) => {
    for (const ground of ["background", "card", "popover", "page"]) expect(at(text, over(t[text]!, share, parse(t[ground]!))), ground).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps a row under the pointer in the list of places at 4.5:1 or more", () => {
    expect(at("sidebar-foreground", over(t["sidebar-accent"]!, parseFloat(t["places-hover"]!) / 100, parse(t.sidebar!)))).toBeGreaterThanOrEqual(4.5);
  });

  it("draws control edges, focus rings and Mood marks at 3:1 or more", () => {
    for (const ground of fills) {
      for (const mark of ["input", "chart-green", "chart-aqua", "chart-yellow", "chart-orange", "chart-red"]) expect(at(mark, ground), `${mark} on ${ground}`).toBeGreaterThanOrEqual(3);
      // The kit's ring: its edge whole.
      expect(at("ring", ground), ground).toBeGreaterThanOrEqual(3);
    }
    expect(at("sidebar-ring", "sidebar")).toBeGreaterThanOrEqual(3);
    // The bar of the list of places, seen while the pointer is over it.
    expect(t["places-scrollbar"]).toBe(t["sidebar-muted-foreground"]);
    expect(at("sidebar-muted-foreground", "sidebar")).toBeGreaterThanOrEqual(3);
    expect(contrast(over(t["places-focus"]!, parseFloat(t["places-focus-share"]!) / 100, parse(t.sidebar!)), t.sidebar!)).toBeGreaterThanOrEqual(3);
  });

  it("keeps a placeholder at 4.5:1 or more in a field, on its fill, as in an outlined button and under the pointer", () => {
    // In light a field has no fill of its own.
    if (scheme === "light") return;
    for (const share of ["control-fill", "control-fill-hover"])
      for (const under of ["background", "card", "popover", "page"]) {
        const field = over(t.input!, parseFloat(t[share]!) / 100, parse(t[under]!));
        for (const text of ["foreground", "muted-foreground"]) expect(contrast(t[text]!, field), `${text}, ${share}, on ${under}`).toBeGreaterThanOrEqual(4.5);
      }
  });

  it("draws a focus ring at 3:1 or more where it is drawn alone, with no edge under it", () => {
    for (const ground of fills) {
      expect(contrast(over(t.ring!, parseFloat(t["focus-share"]!) / 100, parse(t[ground]!)), t[ground]!), ground).toBeGreaterThanOrEqual(3);
      expect(contrast(over(t.destructive!, parseFloat(t["focus-share-danger"]!) / 100, parse(t[ground]!)), t[ground]!), `danger on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps a Mood's name at 4.5:1 or more on its colour, where a Mood is picked", () => {
    const layer = /#\w{8}/.exec(t["mood-deepen"]!)?.[0] ?? "#00000000";
    for (const mood of ["chart-green", "chart-aqua", "chart-yellow", "chart-orange", "chart-red"])
      expect(contrast(t["mood-ink"]!, over(layer, 1, parse(t[mood]!))), mood).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps faded text, a day ahead's too, at 4.5:1 or more", () => {
    // `faded-*` at its least opacity: the floor.
    const floor = Math.max(0.4, parseFloat(t["fade-floor"]!) / 100);
    for (const under of ["background", "card", "page"]) {
      const page = parse(t[under]!);
      for (const text of ["foreground", "faded-muted-foreground"]) expect(contrast(over(t[text]!, floor, page), page), `${text} on ${under}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps a tab's unchosen words and its count at 4.5:1 or more on the tabs' fill", () => {
    const muted = parse(t.muted!);
    const idle = scheme === "dark" ? parse(t["muted-foreground"]!) : over(t.foreground!, parseFloat(t["idle-text-strength"]!) / 100, muted);
    expect(contrast(idle, muted)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(over(idle, parseFloat(t["count-opacity"]!) / 100, muted), muted)).toBeGreaterThanOrEqual(4.5);
  });

  it("draws a Mood alone, at Year, at 3:1 or more", () => {
    for (const mood of ["chart-green", "chart-aqua", "chart-yellow", "chart-orange", "chart-red"])
      for (const ground of ["background", "card"]) expect(contrast(over(t[mood]!, parseFloat(t["mood-shade"]!) / 100, parse(t[ground]!)), t[ground]!), `${mood} on ${ground}`).toBeGreaterThanOrEqual(3);
  });

  it("keeps the words on a Day's Mood tint in Month at 4.5:1 or more", () => {
    for (const mood of ["chart-green", "chart-aqua", "chart-yellow", "chart-orange", "chart-red"])
      for (const ground of ["background", "card"]) expect(at("foreground", over(t[mood]!, parseFloat(t["mood-tint"]!) / 100, parse(t[ground]!))), `${mood} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  });
});
