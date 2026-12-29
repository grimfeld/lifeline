// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// With no ContentContainer above, narrow is the viewport's answer: a phone here.
beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: /max-width: 767px/.test(q), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
});

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.replaceChildren();
});

function render(keepTabs?: boolean): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <Tabs defaultValue="a">
        <TabsList aria-label="Part" keepTabs={keepTabs}>
          <TabsTrigger value="a">First</TabsTrigger>
          <TabsTrigger value="b">Second</TabsTrigger>
        </TabsList>
        <TabsContent value="a">One</TabsContent>
        <TabsContent value="b">Two</TabsContent>
      </Tabs>,
    ),
  );
  return host;
}

describe("TabsList in a narrow container", () => {
  it("is a select of the same choices", () => {
    const host = render();
    expect(host.querySelector("[role=combobox]")!.getAttribute("aria-label")).toBe("Part");
    expect(host.querySelector("[role=tablist]")).toBeNull();
  });

  it("with keepTabs stays a list of tabs, each labelling its panel", () => {
    const host = render(true);
    expect(host.querySelector("[role=combobox]")).toBeNull();
    expect(host.querySelector("[role=tablist]")!.getAttribute("aria-label")).toBe("Part");
    const first = host.querySelector("[role=tab]")!;
    expect(first.textContent).toBe("First");
    expect(host.querySelector("[role=tabpanel]")!.getAttribute("aria-labelledby")).toBe(first.id);
  });
});
