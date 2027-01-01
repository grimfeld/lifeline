// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Input } from "./input";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

function input(size?: "default" | "touch"): HTMLInputElement {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(<Input aria-label="Name" size={size} />));
  return host.querySelector("input")!;
}

describe("Input", () => {
  it("is 32 px high by default", () => {
    const i = input();
    expect(i.getAttribute("data-size")).toBe("default");
    expect(i.className).toContain("h-8");
    expect(i.className).not.toContain("h-11");
  });

  it("is 44 px high to touch with size touch", () => {
    const i = input("touch");
    expect(i.getAttribute("data-size")).toBe("touch");
    expect(i.className).toContain("h-11");
    expect(i.className).not.toContain("h-8");
    // The native attribute (a width in characters) is not what the prop means.
    expect(i.hasAttribute("size")).toBe(false);
  });
});
