import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// A link's colour and a body's type are tokens a theme may set (#885): the editor and reading mode read them.
const css = readFileSync(fileURLToPath(new URL("../../../editor/src/editor.css", import.meta.url)), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** What the rules listing `selector` declare for `property`, in the stylesheet's order. */
const declared = (selector: string, property: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selectors]) => selectors!.split(",").some((s) => s.trim() === selector))
    .flatMap(([, , body]) => [...body!.matchAll(new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`, "g"))].map((m) => m[1]!.trim()));

describe("the editor's stylesheet", () => {
  it.each([".ll-editor .cm-wikilink", ".prose-note a"])("draws %s in the link colour", (selector) => {
    expect(declared(selector, "color")).toEqual(["var(--link)"]);
  });

  it.each([".ll-editor .cm-wikilink", ".prose-note a.wikilink"])("tints %s from the link colour", (selector) => {
    expect(declared(selector, "background")).toEqual(["color-mix(in oklab, var(--link) 10%, transparent)"]);
  });

  // The editor's syntax highlighting draws a link's words over the wikilink's own colour.
  it("highlights a link's words in the link colour", () => {
    const source = readFileSync(fileURLToPath(new URL("../../../editor/src/MarkdownEditorImpl.tsx", import.meta.url)), "utf8");
    expect(source).toContain('{ tag: t.link, color: "var(--link)", textDecoration: "underline" }');
  });

  it("writes a body in the reading font, size (a phone's own) and line height", () => {
    expect(declared(".ll-editor .cm-editor", "font-size")).toEqual(["var(--reading-size)", "var(--reading-size-phone)"]);
    expect(declared(".ll-editor .cm-scroller", "font-family")).toEqual(["var(--font-reading)"]);
    expect(declared(".ll-editor .cm-scroller", "line-height")).toEqual(["var(--reading-leading)"]);
  });

  it("reads a body in the reading font, reading mode's size and the line height", () => {
    expect(declared(".prose-note", "font-family")).toEqual(["var(--font-reading)"]);
    expect(declared(".prose-note", "font-size")).toEqual(["var(--reading-size-read)"]);
    expect(declared(".prose-note", "line-height")).toEqual(["var(--reading-leading)"]);
  });
});
