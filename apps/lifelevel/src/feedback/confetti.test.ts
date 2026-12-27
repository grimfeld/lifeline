// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { confettiBurst } from "./confetti";

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("style");
});

/** The colours one burst paints with, its first frame drawn. */
function burstColours(): Set<string> {
  const colours = new Set<string>();
  const ctx = {
    set fillStyle(colour: string) {
      colours.add(colour);
    },
    clearRect() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    fillRect() {},
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  let frames = 0;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => (frames++ === 0 ? (cb(performance.now()), 1) : 1));
  confettiBurst();
  return colours;
}

it("the pale flecks take the page's spark, so none is white on a light page", () => {
  document.documentElement.style.setProperty("--confetti-spark", "#4a3aa7");
  const colours = burstColours();
  expect(colours).toContain("#4a3aa7");
  expect(colours).not.toContain("#ffffff");
});

it("stays white where nothing names a spark, as in dark", () => {
  expect(burstColours()).toContain("#ffffff");
});
