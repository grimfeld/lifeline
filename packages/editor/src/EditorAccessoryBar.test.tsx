// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { EditorView } from "@codemirror/view";
import { ThemeScope } from "@lifeline/ui";
import { EditorAccessoryBar } from "./EditorAccessoryBar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
