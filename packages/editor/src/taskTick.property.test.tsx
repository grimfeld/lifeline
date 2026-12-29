// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LinkIndex } from "@lifeline/core";
vi.mock("./DaylogBlock", () => ({ DaylogBlock: () => null }));
vi.mock("./AttachmentImage", () => ({ AttachmentImage: () => null }));
vi.mock("./openDocument", () => ({ useOpenDocument: () => () => {}, useOpenLinkRef: () => () => {} }));

import { MarkdownView } from "./MarkdownViewImpl";
import { toggleTaskAt, type TaskPlace } from "./taskTick";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

/** A small seeded generator (mulberry32), so a failing body comes back on every run. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lines a page is made of: tasks of every shape, and what can look like one without being it. */
const PIECES = [
  "- [ ] plain",
  "- [x] done",
  "* [X] starred",
  "+ [ ] plus",
  "1. [ ] first",
  "2) [ ] second",
  "  - [ ] nested",
  "\t- [x] tabbed",
  "   1. [ ] deep",
  "> - [ ] quoted",
  ">> - [x] deeper",
  "> > - [ ] spaced quote",
  "> quoted words",
  ">\t- [ ] tab in a quote",
  "-\t[ ] tab after the marker",
  "- - [ ] list in a list",
  "> -",
  ">   [ ] lazy in a quote",
  "> ```",
  "```",
  "~~~",
  "````md",
  "    - [ ] indented code",
  "<!--",
  "-->",
  "<div>",
  "</div>",
  "Shopping",
  "2. [ ] milk",
  "",
  "",
  "words with [[A Link|alias]] and `- [ ] inline`",
  "- [ ] [[Léa Martin]] at lunch",
  "- [ ]",
  "-",
  "  [ ] lazy",
  "- [ ] trailing  ",
  "---",
  "```daylog",
  "intro\rmore",
  "see [[A\r]] there",
  "see [[A|b\r]] and ![[c.png|d\r]]",
  "- [ ] with [[A\r]] in it",
];

function body(next: () => number): string {
  const n = 1 + Math.floor(next() * 14);
  const lines: string[] = [];
  for (let i = 0; i < n; i++) lines.push(PIECES[Math.floor(next() * PIECES.length)]!);
  const bom = next() < 0.1 ? "\uFEFF" : "";
  const front = next() < 0.25 ? `---\nnote: "- [ ] not one"\n---\n${next() < 0.3 ? "\uFEFF" : ""}` : "";
  const end = next();
  return bom + front + lines.join(end < 0.15 ? "\r\n" : end < 0.3 ? "\r" : "\n");
}

/** The page drawn in reading mode, with what each box hands on when ticked. */
function draw(text: string): { boxes: HTMLElement[]; handed: TaskPlace[] } {
  if (!root) {
    const el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
  }
  const host = document.body.firstElementChild!;
  const handed: TaskPlace[] = [];
  act(() => root!.render(<MarkdownView body={text} index={{ resolve: () => ({ kind: "unresolved" }) } as unknown as LinkIndex} onToggleTask={(at) => handed.push(at)} />));
  return { boxes: [...host.querySelectorAll<HTMLElement>("[data-task]")], handed };
}

const states = (boxes: HTMLElement[]) => boxes.map((b) => b.getAttribute("aria-checked"));

describe("ticking a task while reading (property)", () => {
  it("ticking the k-th drawn box changes exactly that box's source line, and nothing else", () => {
    const next = rng(898);
    for (let run = 0; run < 120; run++) {
      const text = body(next);
      const { boxes, handed } = draw(text);
      const before = states(boxes);
      for (const box of boxes) act(() => box.click());
      for (let k = 0; k < before.length; k++) {
        const ticked = toggleTaskAt(text, handed[k]!);
        const ctx = `body ${JSON.stringify(text)}, box ${k}`;
        expect(ticked, ctx).not.toBeNull();
        // Lines as the parser counts them: `\r\n`, a lone `\r` and `\n` each end one.
        const was = text.split(/\r\n|\r|\n/);
        const now = ticked!.body.split(/\r\n|\r|\n/);
        expect(now.length, ctx).toBe(was.length);
        const changed = was.flatMap((line, i) => (line === now[i] ? [] : [i]));
        expect(changed.length, ctx).toBe(1);
        const [a, b] = [was[changed[0]!]!, now[changed[0]!]!];
        const at = [...a].findIndex((c, i) => c !== b[i]);
        expect(a.slice(0, at) + a.slice(at + 1), ctx).toBe(b.slice(0, at) + b.slice(at + 1));
        expect((a[at] === " ") !== (b[at] === " ") && /^[ xX]$/.test(a[at]!) && /^[ xX]$/.test(b[at]!), ctx).toBe(true);
        // Drawn again, that box alone has flipped.
        expect(states(draw(ticked!.body).boxes), ctx).toEqual(before.map((s, i) => (i === k ? (s === "true" ? "false" : "true") : s)));
      }
    }
  }, 30_000);
});
