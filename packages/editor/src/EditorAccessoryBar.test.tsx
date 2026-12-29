// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { EditorView as RealEditorView, type EditorView } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { ThemeScope } from "@lifeline/ui";
import { EditorAccessoryBar, endWritingKeymap } from "./EditorAccessoryBar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The desk: no media query matches (jsdom has no `matchMedia` of its own).
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

function render(node: React.ReactNode): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}

const view = {} as EditorView;
const bar = () => document.querySelector<HTMLElement>("[role=toolbar][aria-label='Markdown actions']")!;

describe("EditorAccessoryBar", () => {
  it("opened from a themed area, carries its theme at the body", () => {
    const host = render(
      <ThemeScope theme={{ id: "paper", light: { background: "ivory" }, dark: { background: "brown" } }} scheme="dark">
        <EditorAccessoryBar view={view} inset={0} />
      </ThemeScope>,
    );
    const el = bar();
    expect(host.contains(el)).toBe(false);
    expect(el.getAttribute("data-theme")).toBe("paper");
    expect(el.classList.contains("dark")).toBe(true);
    expect(el.style.getPropertyValue("--background")).toBe("brown");
  });

  it("outside any scope, is as today", () => {
    render(<EditorAccessoryBar view={view} inset={0} />);
    const el = bar();
    expect(el.hasAttribute("data-theme")).toBe(false);
    expect(el.classList.contains("dark")).toBe(false);
    expect(el.style.getPropertyValue("--background")).toBe("");
  });
});

/** A real editor over `doc`, with `from..to` selected and the caret in it. */
function realView(doc: string, from: number, to: number): EditorView {
  const parent = document.createElement("div");
  document.body.append(parent);
  const v = new RealEditorView({ state: EditorState.create({ doc, selection: { anchor: from, head: to }, extensions: [endWritingKeymap] }), parent });
  v.focus();
  return v;
}
const names = () => [...bar().querySelectorAll("button")].map((b) => b.getAttribute("aria-label") ?? b.textContent);
const press = (name: string) => {
  const b = [...bar().querySelectorAll<HTMLButtonElement>("button")].find((x) => (x.getAttribute("aria-label") ?? x.textContent) === name)!;
  act(() => b.click());
};

describe("the row at the desk", () => {
  it("is drawn in the page, not over it, with every phone key but Left and Right, and Done", () => {
    const host = render(<EditorAccessoryBar view={view} place="page" />);
    expect(host.contains(bar())).toBe(true);
    expect(bar().className).not.toContain("fixed");
    expect(bar().className).not.toContain("md:hidden");
    const desk = names();
    expect(desk).not.toContain("Left");
    expect(desk).not.toContain("Right");
    expect(desk).toEqual(expect.arrayContaining(["Link a note", "Image", "Bold", "Italic", "Undo", "Redo", "Done"]));
  });

  it("draws each key as the kit's Button, named by its Tip and with no title of its own", () => {
    render(<EditorAccessoryBar view={view} place="page" />);
    const keys = [...bar().querySelectorAll("button")].filter((b) => b.textContent !== "Done");
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) {
      expect(k.getAttribute("data-variant"), "the kit's ghost Button").toBe("ghost");
      expect(k.hasAttribute("title")).toBe(false);
      expect(k.getAttribute("aria-label")).toBeTruthy();
    }
  });

  it("formats the selection and keeps the caret in the text", () => {
    const v = realView("say hello", 4, 9);
    render(<EditorAccessoryBar view={v} place="page" />);
    press("Bold");
    expect(v.state.doc.toString()).toBe("say **hello**");
    const sel = v.state.selection.main;
    expect(v.state.sliceDoc(sel.from, sel.to)).toBe("hello");
    expect(v.hasFocus).toBe(true);
    v.destroy();
  });
});

describe("Done", () => {
  it("is on the phone's row too, with the Left and Right keys", () => {
    render(<EditorAccessoryBar view={view} inset={0} />);
    expect(names()).toEqual(expect.arrayContaining(["Left", "Right", "Done"]));
  });

  it("ends writing: the text lets go of the caret", () => {
    const v = realView("say hello", 3, 3);
    expect(v.hasFocus).toBe(true);
    render(<EditorAccessoryBar view={v} place="page" />);
    press("Done");
    expect(v.hasFocus).toBe(false);
    v.destroy();
  });
});

describe("Esc", () => {
  it("ends writing too", () => {
    const v = realView("say hello", 3, 3);
    const esc = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    act(() => {
      v.contentDOM.dispatchEvent(esc);
    });
    expect(v.hasFocus).toBe(false);
    // Answered: what listens past the editor (a Manuscript's Focus) leaves this Esc alone.
    expect(esc.defaultPrevented).toBe(true);
    v.destroy();
  });
});
