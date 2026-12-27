// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ThemeScope, type ThemeScheme } from "../ui/theme-scope";
import { GraphView } from "./GraphViewImpl";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The colour of each edge stroked, in drawing order: the canvas itself is not there in jsdom. */
let strokes: string[];
let host: HTMLDivElement;
let root: Root;

// jsdom resolves no tokens: `--muted-foreground` answers for the nearest light or dark choice, as the CSS does.
const INK = { dark: "rgb(200, 200, 200)", light: "rgb(90, 90, 90)" };
const inkAt = (el: Element) => INK[el.closest(".light, .dark")?.classList.contains("light") ? "light" : "dark"];

beforeEach(() => {
  strokes = [];
  const ctx = new Proxy({ strokeStyle: "" } as Record<string, unknown>, {
    get: (t, key) => (key === "stroke" ? () => strokes.push(t.strokeStyle as string) : key in t ? t[key as string] : () => {}),
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  vi.spyOn(window, "getComputedStyle").mockImplementation(
    (el) => ({ getPropertyValue: (name: string) => (name === "--muted-foreground" ? inkAt(el) : "") }) as CSSStyleDeclaration,
  );
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.documentElement.className = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const nodes = [
  { id: "a", label: "A", kind: "doc" as const, degree: 1 },
  { id: "b", label: "B", kind: "doc" as const, degree: 1 },
];
const edges = [{ source: "a", target: "b", weight: 1 }];
const graph = <GraphView nodes={nodes} edges={edges} />;

it("redraws in the new colours when the page's light or dark changes", async () => {
  document.documentElement.className = "dark";
  act(() => root.render(graph));
  expect(strokes.at(-1)).toBe(INK.dark);

  await act(async () => void (document.documentElement.className = "light"));
  expect(strokes.at(-1)).toBe(INK.light);
});

it("redraws when the light or dark of the area around it changes", () => {
  const scoped = (scheme: ThemeScheme) => (
    <ThemeScope theme={null} scheme={scheme}>
      {graph}
    </ThemeScope>
  );
  act(() => root.render(scoped("dark")));
  expect(strokes.at(-1)).toBe(INK.dark);

  act(() => root.render(scoped("light")));
  expect(strokes.at(-1)).toBe(INK.light);
});
