// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ToggleGroup, ToggleGroupItem } from "./toggle-group";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A phone: no ContentContainer, so `useNarrow()` answers with the viewport. */
beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: /max-width: 767px/.test(q), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
});

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
});

function trigger(size?: "touch"): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <ToggleGroup aria-label="Distance" value="a" onValueChange={() => {}} size={size}>
        <ToggleGroupItem value="a">A</ToggleGroupItem>
        <ToggleGroupItem value="b">B</ToggleGroupItem>
      </ToggleGroup>,
    ),
  );
  return host.querySelector("[data-slot=toggle-group]")!;
}

describe("ToggleGroup in a narrow container", () => {
  it("is a select of the usual height", () => {
    expect(trigger().getAttribute("data-size")).toBe("default");
  });

  it("is a select 44 px high to touch with size touch", () => {
    const t = trigger("touch");
    expect(t.getAttribute("data-size")).toBe("touch");
    expect(t.className).toContain("data-[size=touch]:h-11");
  });
});
