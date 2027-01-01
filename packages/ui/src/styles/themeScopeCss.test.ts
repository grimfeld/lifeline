// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "tailwindcss";
import { beforeAll, describe, expect, it } from "vitest";

// What draws with a token follows the nearest ThemeScope (ADR 0143), not the page
// root: the `dark:` variant, the fonts, the drawn objects' shading and the Map's
// darkened tiles. The kit's CSS is compiled here with Tailwind as the app does, then
// checked against a small DOM: jsdom matches selectors but resolves no `var()`, so
// `computedVars` below does the custom-property cascade itself.

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const globals = path.join(kit, "src/styles/globals.css");
const mapCss = readFileSync(path.join(kit, "src/components/map/map.css"), "utf8");
const requireFromKit = createRequire(path.join(kit, "package.json"));

async function build(candidates: string[]) {
  const compiler = await compile(readFileSync(globals, "utf8"), {
    base: path.dirname(globals),
    async loadStylesheet(id: string, base: string) {
      let file: string | null = null;
      try {
        file = id.startsWith(".") ? path.resolve(base, id) : requireFromKit.resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id);
      } catch {
        file = null; // A font's stylesheet the kit can't resolve from Node: nothing here reads it.
      }
      return { path: file ?? id, base: file ? path.dirname(file) : base, content: file?.endsWith(".css") ? readFileSync(file, "utf8") : "" };
    },
  });
  return compiler.build(candidates);
}

type Rule = { selector: string; decls: [string, string][] };

/** Whether a container query on the `content` container (`(width >= 75rem)`, or `<`) holds at `width` px. */
const holds = (query: string, width: number) => {
  const m = /^@container content \(width (>=|<) (\d+)rem\)$/.exec(query);
  return !!m && (m[1] === "<" ? width < Number(m[2]) * 16 : width >= Number(m[2]) * 16);
};

/**
 * The style rules of a stylesheet, `@layer` blocks flattened, other at-rules skipped.
 * Given a container `width`, a container query nested in a rule that holds at it adds
 * its declarations to that rule.
 */
function rules(css: string, width?: number): Rule[] {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: Rule[] = [];
  const walk = (s: string) => {
    let i = 0;
    while (i < s.length) {
      const open = s.indexOf("{", i);
      if (open < 0) return;
      const prelude = s.slice(i, open).replace(/^[^{}]*;/, "").trim();
      let depth = 1;
      let j = open + 1;
      for (; j < s.length && depth > 0; j++) depth += s[j] === "{" ? 1 : s[j] === "}" ? -1 : 0;
      const body = s.slice(open + 1, j - 1);
      if (prelude.startsWith("@layer")) walk(body);
      else if (!prelude.startsWith("@") && (width !== undefined || !body.includes("{"))) {
        const nested: string[] = [];
        const own = body.replace(/(@container [^{]*?)\s*\{([^{}]*)\}/g, (_, query: string, inner: string) => {
          if (width !== undefined && holds(query, width)) nested.push(inner);
          return "";
        });
        const decls = [own, ...nested]
          .join(";")
          .split(/;(?![^(]*\))/)
          .map((d) => d.trim())
          .filter(Boolean)
          .map((d) => [d.slice(0, d.indexOf(":")).trim(), d.slice(d.indexOf(":") + 1).trim()] as [string, string]);
        out.push({ selector: prelude, decls });
      }
      i = j;
    }
  };
  walk(src);
  return out;
}

const matches = (el: Element, selector: string) => {
  try {
    return el.matches(selector);
  } catch {
    return false; // A selector jsdom can't parse (`::-webkit-…`) matches nothing here.
  }
};

/** Substitutes every `var(--x, fallback)` in `value` from `vars`. */
function substitute(value: string, vars: (name: string) => string | undefined): string {
  let v = value;
  for (let guard = 0; guard < 20 && v.includes("var("); guard++) {
    v = v.replace(/var\((--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g, (_, name: string, fallback?: string) => vars(name) ?? fallback ?? "");
  }
  return v;
}

/** An element's custom properties, as the browser computes them: inherited, then its own rules and inline style, each resolved at the element. */
function computedVars(el: Element | null, sheet: Rule[]): Map<string, string> {
  if (!el) return new Map();
  const inherited = computedVars(el.parentElement, sheet);
  const own = new Map<string, string>();
  for (const r of sheet) if (matches(el, r.selector)) for (const [k, v] of r.decls) if (k.startsWith("--")) own.set(k, v);
  const style = (el as HTMLElement).style;
  for (let i = 0; i < style.length; i++) if (style[i]!.startsWith("--")) own.set(style[i]!, style.getPropertyValue(style[i]!).trim());
  const out = new Map(inherited);
  const resolving = new Set<string>();
  const get = (name: string): string | undefined => {
    if (!own.has(name)) return out.get(name);
    if (resolving.has(name)) return undefined;
    resolving.add(name);
    const v = substitute(own.get(name)!, get);
    resolving.delete(name);
    return v;
  };
  for (const name of own.keys()) out.set(name, get(name)!);
  return out;
}

/** The value `property` takes on `el` from the last rule that sets it, resolved at `el`. */
function resolved(el: Element, property: string, sheet: Rule[]): string | undefined {
  let value: string | undefined;
  for (const r of sheet) if (matches(el, r.selector)) for (const [k, v] of r.decls) if (k === property) value = v;
  if (value === undefined) return el.parentElement ? resolved(el.parentElement, property, sheet) : undefined;
  const vars = computedVars(el, sheet);
  return substitute(value, (n) => vars.get(n));
}

const tokens = (t: Record<string, string>) => Object.entries(t).map(([k, v]) => `--${k}: ${v}`).join("; ");

describe("a ThemeScope's tokens reach what draws with them", () => {
  const drawn = ["book-page-edges", "book-spine", "book-fold", "poster-lit", "case-rim", "record-grooves", "deck-plinth", "handheld-body", "stage-layer", "deck-body", "image-edge"];
  let sheet: Rule[];
  beforeAll(async () => {
    sheet = rules(await build([...drawn, "font-sans", "font-heading", "font-mono", "text-xl", "rounded-[min(var(--radius-md),10px)]", "dark:bg-red-500", "faded-60", "text-muted-foreground"]));
  });

  const area = (theme: Record<string, string>, inner: string) => {
    document.documentElement.className = "dark";
    document.body.innerHTML = `<div data-theme="paper" class="dark" style="${tokens(theme)}">${inner}</div><div id="outside">${inner}</div>`;
    return { inside: document.querySelector("[data-theme] > *")!, outside: document.querySelector("#outside > *")! };
  };

  const shading = {
    "book-page": "red",
    "book-page-line": "orange",
    "book-spine-shade": "teal",
    "book-spine-light": "olive",
    "poster-rim": "navy",
    "poster-glow": "pink",
    "case-rim": "gold",
    "record-label": "lime",
    "record-disc": "maroon",
    "record-groove": "silver",
    "record-groove-light": "white",
    "book-fold": "tan",
    "poster-glow-size": "7px",
    "deck-platter": "beige",
    "deck-platter-end": "khaki",
    handheld: "plum",
    "handheld-end": "indigo",
    "stage-layer": "coral",
    "stage-layer-strength": "42%",
    background: "ivory",
    deck: "azure",
    "deck-shadow": "none",
    "cover-edge": "peru",
  };
  const property = {
    "book-page-edges": "background",
    "book-spine": "background",
    "book-fold": "background",
    "poster-lit": "box-shadow",
    "case-rim": "box-shadow",
    "record-grooves": "background",
    "deck-plinth": "background",
    "handheld-body": "background",
    "stage-layer": "background",
    "deck-body": "background",
    "image-edge": "outline",
  };
  /** A second property a utility draws with, and the token values it must show. */
  const also: Record<string, [string, string]> = { "stage-layer": ["opacity", "42%"] };
  const expected: Record<string, string[]> = {
    "book-page-edges": ["red", "orange"],
    "book-spine": ["teal", "olive"],
    "book-fold": ["tan"],
    "poster-lit": ["navy", "pink", "7px"],
    "case-rim": ["gold"],
    "record-grooves": ["ivory", "lime", "maroon", "silver", "white"],
    "deck-plinth": ["beige", "khaki"],
    "handheld-body": ["plum", "indigo"],
    "stage-layer": ["coral"],
    "deck-body": ["azure"],
    "image-edge": ["peru"],
  };

  it.each(drawn)("draws %s with the nearest scope's shading, and the page's outside it", (utility) => {
    const { inside, outside } = area(shading, `<span class="${utility}"></span>`);
    const prop = property[utility as keyof typeof property];
    for (const colour of expected[utility]!) {
      expect(resolved(inside, prop, sheet)).toContain(colour);
      expect(resolved(outside, prop, sheet)).not.toContain(colour);
    }
    expect(resolved(outside, prop, sheet)).toMatch(/oklch|transparent/);
    if (also[utility]) {
      const [second, value] = also[utility];
      expect(resolved(inside, second, sheet)).toBe(value);
      expect(resolved(outside, second, sheet)).toBe("90%");
    }
  });

  it("fades what is set back no further than the nearest scope's floor", () => {
    const { inside, outside } = area({ "fade-floor": "90%" }, `<span class="faded-60"></span>`);
    const faded = (el: Element) => resolved(el, "opacity", sheet)!.replace(/60 \* 1%/, "60%");
    expect(faded(inside)).toMatch(/^max\((calc\()?60%\)?, 90%\)$/);
    expect(faded(outside)).toMatch(/^max\((calc\()?60%\)?, 0%\)$/);
  });

  it("turns the muted text of what is set back to the scope's own grey for it", () => {
    const { inside, outside } = area({ "faded-muted-foreground": "red" }, `<span class="faded-60"><i class="text-muted-foreground"></i></span>`);
    expect(resolved(inside.querySelector("i") ?? inside, "color", sheet)).toBe("red");
    expect(resolved(outside.querySelector("i") ?? outside, "color", sheet)).toBe("oklch(0.708 0 0)");
  });

  it("sets the scope's text in its font-sans, and headings follow it unless it names a heading font", () => {
    const { inside, outside } = area({ "font-sans": "Paper Sans" }, `<h2 class="font-heading"></h2>`);
    expect(resolved(inside.parentElement!, "font-family", sheet)).toBe("Paper Sans");
    expect(resolved(inside, "font-family", sheet)).toBe("Paper Sans");
    expect(resolved(outside, "font-family", sheet)).toMatch(/Geist/);
    expect(resolved(document.documentElement, "font-family", sheet)).toMatch(/Geist/);

    const both = area({ "font-sans": "Paper Sans", "font-heading": "Paper Display" }, `<h2 class="font-heading"></h2>`);
    expect(resolved(both.inside, "font-family", sheet)).toBe("Paper Display");
  });

  it.each(["font-sans", "font-mono"])("draws %s with the scope's own font", (utility) => {
    const { inside, outside } = area({ [utility]: "Paper Face" }, `<span class="${utility}"></span>`);
    expect(resolved(inside, "font-family", sheet)).toBe("Paper Face");
    expect(resolved(outside, "font-family", sheet)).not.toBe("Paper Face");
  });

  it("draws amounts in the scope's own face, and in the page's text font where it names none", async () => {
    const own = rules(await build(["font-amount"]));
    const named = area({ "font-amount": "Paper Figures", "font-sans": "Paper Sans" }, `<span class="font-amount"></span>`);
    expect(resolved(named.inside, "font-family", own)).toBe("Paper Figures");
    expect(resolved(named.outside, "font-family", own)).toMatch(/Geist/);
    const unnamed = area({ "font-sans": "Paper Sans" }, `<span class="font-amount"></span>`);
    expect(resolved(unnamed.inside, "font-family", own)).toBe("Paper Sans");
  });

  it("gives a Card the scope's own corner, apart from its radius, and Lifeline's its xl step", async () => {
    const own = rules(await build(["rounded-(--radius-card)", "rounded-lg"]));
    const both = area({ radius: "12px", "radius-card": "18px" }, `<div class="rounded-(--radius-card)"></div>`);
    expect(resolved(both.inside, "border-radius", own)).toBe("18px");
    expect(resolved(both.outside, "border-radius", own)).toBe("calc(0.625rem * 1.4)");
    const radiusOnly = area({ radius: "2px" }, `<div class="rounded-(--radius-card)"></div>`);
    expect(resolved(radiusOnly.inside, "border-radius", own)).toBe("calc(2px * 1.4)");
  });

  it("derives the radius steps read through a variable from the scope's own radius", () => {
    const { inside, outside } = area({ radius: "2rem" }, `<button class="rounded-[min(var(--radius-md),10px)]"></button>`);
    expect(resolved(inside, "border-radius", sheet)).toBe("min(calc(2rem * 0.8), 10px)");
    expect(resolved(outside, "border-radius", sheet)).toBe("min(calc(0.625rem * 0.8), 10px)");
  });

  // Lifeline's theme sets no values of its own: an area set back to it inside a
  // themed one (an App choosing Lifeline's inside a themed Module) must take the
  // page's fonts, radius, type sizes and shading again, as its dialogs at the body do.
  describe.each(["dark", "light"])("an area set back to Lifeline's theme inside a themed one (%s)", (scheme) => {
    const themed = {
      "font-sans": "Paper Sans",
      "font-mono": "Paper Mono",
      "font-heading": "Paper Display",
      radius: "2rem",
      "text-xl": "3rem",
      "text-xl--line-height": "1.1",
      paper: "red",
      "screen-bezel": "red",
      deck: "red",
      handheld: "red",
      wall: "red",
      frame: "red",
      "book-page": "red",
      "poster-rim": "red",
      case: "red",
      "record-label": "red",
      "title-weight": "900",
      "page-title-size": "5rem",
      "page-title-lg-size": "5rem",
      "page-title-sm-size": "5rem",
      "stage-title-size": "5rem",
      "stage-title-size-narrow": "5rem",
      "stage-title-size-wide": "5rem",
      "record-disc": "red",
      "book-fold": "red",
      "poster-glow-size": "1px",
      "deck-platter-end": "red",
      "handheld-end": "red",
      "handheld-pad": "red",
      "handheld-key-2": "red",
      "screen-bar": "red",
      "paper-line": "red",
      "plank-nightstand": "red",
      "stage-layer-strength": "1%",
      "stage-layer": "red",
      "stage-muted-foreground": "red",
      "stage-current": "red",
      "cover-missing": "red",
      love: "red",
      "love-soft": "red",
      "love-tile": "red",
      "love-foreground": "red",
      "love-muted-foreground": "red",
      star: "red",
      "star-hover": "red",
      "star-glance": "red",
      "star-tile": "red",
      "count-opacity": "1%",
      "undated-part-strength": "1%",
      "idle-text-strength": "1%",
      "cover-edge": "red",
      "deck-shadow": "none",
      "deck-heard": "red",
      "screen-watched": "red",
      "part-read": "red",
      "plank-button": "red",
      "plank-button-edge": "red",
      "stage-control": "red",
      "stage-pale-dim": "1%",
      "fade-floor": "1%",
      "editor-placeholder": "red",
      "tick-edge": "red",
      "tinted-muted-foreground": "red",
      "faded-muted-foreground": "red",
      page: "red",
      "page-surround": "red",
      "page-foreground": "red",
      "page-muted-foreground": "red",
      "page-shadow": "none",
      link: "red",
      "font-reading": "Paper Reading",
      "day-title-size": "5rem",
      "day-title-style": "italic",
      "reading-size": "5rem",
      "reading-size-phone": "5rem",
      "reading-size-read": "5rem",
      "reading-leading": "3",
      "day-title-size-narrow": "5rem",
      "window-bar": "red",
      "places-row": "red",
      "places-hover": "1%",
      "places-focus": "red",
      "places-focus-share": "1%",
      "places-scrollbar": "red",
      "mood-tint": "1%",
      "mood-shade": "1%",
      "part-title-font": "Paper Display",
      "part-title-color": "red",
      "part-title-size": "5rem",
      "part-title-sm-size": "5rem",
      "part-title-day-size": "5rem",
      "doc-title-font": "Paper Display",
      "doc-title-weight": "900",
      "doc-title-size": "5rem",
      "doc-title-size-md": "5rem",
      "doc-title-fill": "1%",
      "review-title-size": "5rem",
      "review-title-size-md": "5rem",
      "control-fill": "1%",
      "control-fill-hover": "1%",
      "control-fill-disabled": "1%",
      "focus-share": "1%",
      "focus-share-danger": "1%",
      "mood-deepen": "red",
      "mood-ink": "red",
    };
    const nest = () => {
      document.documentElement.className = scheme;
      document.body.innerHTML = `<div data-theme="paper" class="${scheme}" style="${tokens(themed)}"><div data-theme="lifeline" class="${scheme}" id="lifeline"><h2 class="font-heading"></h2></div></div>`;
      return document.getElementById("lifeline")!;
    };

    it("takes the page's value of every token a theme may set beyond its colours", () => {
      const lifeline = nest();
      const page = computedVars(document.documentElement, sheet);
      const own = computedVars(lifeline, sheet);
      for (const name of Object.keys(themed)) {
        expect(page.get(`--${name}`), name).toBeTruthy();
        expect(own.get(`--${name}`), name).toBe(page.get(`--${name}`));
      }
    });

    it("sets its text and headings in the page's font", () => {
      const lifeline = nest();
      expect(resolved(lifeline, "font-family", sheet)).toMatch(/Geist/);
      expect(resolved(lifeline.firstElementChild!, "font-family", sheet)).toMatch(/Geist/);
    });

    it("leaves the themed area its own values", () => {
      const outer = nest().parentElement!;
      const own = computedVars(outer, sheet);
      for (const [name, value] of Object.entries(themed)) expect(own.get(`--${name}`), name).toBe(value);
    });
  });

  // The reading page's tokens (#885): the sheet, its surround and a Day's date.
  describe("the sheet a page is written on", () => {
    let css: Rule[];
    beforeAll(async () => {
      css = rules(await build(["page-sheet", "bg-page-surround", "text-link", "title-day", "text-muted-foreground"]), 1000);
    });
    const theme = {
      page: "ivory",
      "page-surround": "tan",
      "page-foreground": "navy",
      "page-muted-foreground": "olive",
      "page-shadow": "0 1px 3px teal",
      link: "plum",
      "day-title-size": "38px",
      "day-title-style": "italic",
    };

    it("takes the scope's colours and shadow, its second lines too", () => {
      const { inside } = area(theme, `<div class="page-sheet"><i class="text-muted-foreground"></i></div>`);
      expect(resolved(inside, "background-color", css)).toBe("ivory");
      expect(resolved(inside, "color", css)).toBe("navy");
      expect(resolved(inside, "box-shadow", css)).toBe("0 1px 3px teal");
      expect(resolved(inside.firstElementChild!, "color", css)).toBe("olive");
    });

    it("is Lifeline's page outside a theme: its background, text and second lines, with no shadow", () => {
      const { outside } = area(theme, `<div class="page-sheet"><i class="text-muted-foreground"></i></div>`);
      const page = computedVars(document.documentElement, css);
      expect(resolved(outside, "background-color", css)).toBe(page.get("--background"));
      expect(resolved(outside, "color", css)).toBe(page.get("--foreground"));
      expect(resolved(outside, "box-shadow", css)).toBe("none");
      expect(resolved(outside.firstElementChild!, "color", css)).toBe(page.get("--muted-foreground"));
    });

    it.each([
      ["bg-page-surround", "background-color", "tan"],
      ["text-link", "color", "plum"],
      ["title-day", "font-size", "38px"],
      ["title-day", "font-style", "italic"],
    ])("draws %s's %s as the scope says", (utility, property, value) => {
      const { inside } = area(theme, `<span class="${utility}"></span>`);
      expect(resolved(inside, property, css)).toBe(value);
    });

    it.each([
      [360, "27px"],
      [767, "27px"],
      [768, "38px"],
      [1600, "38px"],
    ])("draws a Day's date in a %ipx container at the scope's size for it: %s", async (width, expected) => {
      const { inside } = area({ "day-title-size": "38px", "day-title-size-narrow": "27px" }, `<span class="title-day"></span>`);
      expect(resolved(inside, "font-size", rules(await build(["title-day"]), width))).toBe(expected);
    });

    it("draws a Day's date of over 60 letters at the narrow size at any width", () => {
      const { inside } = area({ "day-title-size": "38px", "day-title-size-narrow": "27px" }, `<span class="title-day" data-long></span>`);
      expect(resolved(inside, "font-size", css)).toBe("27px");
    });

    it("draws a Day's date at the page title's size, upright, on Lifeline's theme", () => {
      const { outside } = area({}, `<span class="title-day"></span>`);
      expect(resolved(outside, "font-size", css)).toBe("1.25rem");
      expect(resolved(outside, "font-style", css)).toBe("normal");
    });
  });

  // The titles of a page's parts (#885): what Lifeline's theme draws them at, and a theme's own.
  describe("the title of a page's part", () => {
    let css: Rule[];
    beforeAll(async () => {
      css = rules(await build(["title-part", "title-part-sm", "title-part-day", "title-doc", "font-reading", "mood-tile", "mood-name"]), 1000);
    });

    it.each([
      ["title-part", "0.875rem"],
      ["title-part-sm", "0.875rem"],
      ["title-part-day", "1rem"],
    ])("keeps %s at %s, upright, in the page's font, on Lifeline's theme", (utility, size) => {
      const { outside } = area({}, `<h2 class="${utility}"></h2>`);
      expect(resolved(outside, "font-size", css)).toBe(size);
      expect(resolved(outside, "font-family", css)).toMatch(/Geist/);
      expect(resolved(outside, "font-style", css) ?? "normal").toBe("normal");
    });

    it.each([
      ["title-part", "part-title-size"],
      ["title-part-sm", "part-title-sm-size"],
      ["title-part-day", "part-title-day-size"],
    ])("draws %s as the scope says", (utility, token) => {
      const { inside } = area({ [token]: "2rem", "part-title-font": "Paper Display" }, `<h2 class="${utility}"></h2>`);
      expect(resolved(inside, "font-size", css)).toBe("2rem");
      expect(resolved(inside, "font-family", css)).toBe("Paper Display");
    });

    it("draws a page's own name, and words read back, in the scope's fonts", () => {
      const { inside, outside } = area({ "doc-title-font": "Paper Display", "doc-title-weight": "500", "font-reading": "Paper Reading" }, `<p class="title-doc font-reading"></p>`);
      expect(resolved(inside, "font-weight", css)).toBe("500");
      expect(resolved(outside, "font-weight", css)).toBe("600");
      const words = area({ "font-reading": "Paper Reading" }, `<p class="font-reading"></p>`);
      expect(resolved(words.inside, "font-family", css)).toBe("Paper Reading");
      expect(resolved(words.outside, "font-family", css)).toMatch(/Geist/);
    });

    it("draws a Mood's name in the scope's ink, over its colour deepened as the scope says", () => {
      const { inside, outside } = area({ "mood-ink": "navy", "mood-deepen": "linear-gradient(teal, teal)" }, `<button class="mood-tile mood-name"></button>`);
      expect(resolved(inside, "color", css)).toBe("navy");
      expect(resolved(inside, "background-image", css)).toContain("teal");
      expect(resolved(outside, "background-image", css)).toBe("none");
    });
  });

  // The titles' type (#849): the kit's page titles and the stage's, each in the heading font.
  describe("a title takes its font, weight and size from the nearest scope", () => {
    const titles = ["title-page", "title-page-lg", "title-page-sm", "title-stage"];
    let css: string;
    beforeAll(async () => {
      css = await build(["title-face", ...titles]);
    });

    const size = (el: Element, width: number) => resolved(el, "font-size", rules(css, width));

    it.each([
      // Lifeline's theme: what every one of these titles was drawn at.
      ["title-page", "1.25rem"],
      ["title-page-lg", "1.5rem"],
      ["title-page-sm", "1.125rem"],
      ["title-stage", "1.5rem"],
    ])("keeps %s at %s, 600, in the page's font, at any width", (utility, lifeline) => {
      const { outside } = area({}, `<h1 class="title-face ${utility}"></h1>`);
      for (const width of [360, 1000, 1600]) expect(size(outside, width)).toBe(lifeline);
      expect(resolved(outside, "font-weight", rules(css, 1000))).toBe("600");
      expect(resolved(outside, "font-family", rules(css, 1000))).toMatch(/Geist/);
    });

    it.each(["title-page", "title-page-lg", "title-page-sm"])("draws %s as the scope says", (utility) => {
      const { inside } = area({ "font-heading": "Paper Display", "title-weight": "700", [`${utility.replace("title-page", "page-title")}-size`]: "2rem" }, `<h1 class="title-face ${utility}"></h1>`);
      for (const width of [360, 1600]) expect(size(inside, width)).toBe("2rem");
      expect(resolved(inside, "font-weight", rules(css, 1000))).toBe("700");
      expect(resolved(inside, "font-family", rules(css, 1000))).toBe("Paper Display");
    });

    it.each([
      [360, "28px"],
      [767, "28px"],
      [768, "38px"],
      [1199, "38px"],
      [1200, "54px"],
      [1600, "54px"],
    ])("draws the stage's title in a %ipx container at the scope's size for it: %s", (width, expected) => {
      const { inside } = area({ "stage-title-size": "38px", "stage-title-size-narrow": "28px", "stage-title-size-wide": "54px" }, `<h2 class="title-stage"></h2>`);
      expect(size(inside, width)).toBe(expected);
    });
  });

  describe("the dark: variant follows the nearest light or dark choice", () => {
    const takesDark = (html: string) => {
      document.documentElement.className = "";
      document.body.innerHTML = html;
      const el = document.getElementById("t")!;
      el.classList.add("dark:bg-red-500");
      return sheet.some((r) => r.selector.includes("dark\\:bg-red-500") && matches(el, r.selector));
    };

    it.each([
      ["inside a dark page", `<div class="dark"><i id="t"></i></div>`, true],
      ["on a dark scope itself", `<div class="dark" id="t"></div>`, true],
      ["in a light area inside a dark page", `<div class="dark"><div class="light"><i id="t"></i></div></div>`, false],
      ["on a light scope inside a dark page", `<div class="dark"><div class="light" id="t"></div></div>`, false],
      ["in a dark area inside a light page", `<div class="light"><div class="dark"><i id="t"></i></div></div>`, true],
      ["in a dark area inside a light area inside a dark page", `<div class="dark"><div class="light"><div class="dark"><b><i id="t"></i></b></div></div></div>`, true],
      ["in a light area inside a dark area inside a light page", `<div class="light"><div class="dark"><div class="light"><i id="t"></i></div></div></div>`, false],
      ["in a light page", `<div class="light"><i id="t"></i></div>`, false],
      ["with no choice at all", `<div><i id="t"></i></div>`, false],
    ])("%s: %s", (_, html, dark) => {
      expect(takesDark(html)).toBe(dark);
    });
  });
});

describe("the Map's darkened tiles follow the nearest light or dark choice", () => {
  const tileRules = rules(mapCss).filter((r) => r.selector.includes("leaflet-tile-pane") && r.decls.some(([k]) => k === "filter"));
  const darkened = (html: string) => {
    document.documentElement.className = "";
    document.body.innerHTML = html;
    const pane = document.querySelector(".leaflet-tile-pane")!;
    return tileRules.some((r) => matches(pane, r.selector));
  };

  it.each([
    ["in a dark page", `<div class="dark"><div class="leaflet-tile-pane"></div></div>`, true],
    ["in a light area inside a dark page", `<div class="dark"><div class="light"><div class="leaflet-tile-pane"></div></div></div>`, false],
    ["in a dark area inside a light page", `<div class="light"><div class="dark"><div class="leaflet-tile-pane"></div></div></div>`, true],
    ["in a light page", `<div class="light"><div class="leaflet-tile-pane"></div></div>`, false],
  ])("%s", (_, html, dark) => {
    expect(tileRules.length).toBeGreaterThan(0);
    expect(darkened(html)).toBe(dark);
  });
});
