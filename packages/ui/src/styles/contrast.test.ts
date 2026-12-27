import { describe, expect, it } from "vitest";
import { contrast, over, parse, tokenBlock, wornTokens } from "./contrast";

describe("contrast", () => {
  it("matches WCAG's worked values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });

  it("reads oklch as the browser does, and lays a colour over another at a share", () => {
    expect(contrast("oklch(1 0 0)", "oklch(0 0 0)")).toBeCloseTo(21, 3);
    // #808080 is oklch(59.99% 0 0), and #ff0000 oklch(62.8% 0.2577 29.23) (CSS Color 4's conversions).
    expect(parse("oklch(59.99% 0 0)").rgb.map((c) => Math.round(c * 255))).toEqual([128, 128, 128]);
    expect(parse("oklch(0.628 0.2577 29.23)").rgb.map((c) => Math.round(c * 255))).toEqual([255, 0, 0]);
    expect(over("#000000", 0.5, parse("#ffffff")).rgb).toEqual([0.5, 0.5, 0.5]);
    expect(over("#00000080", 1, parse("#ffffff")).rgb[0]).toBeCloseTo(0.498, 3);
  });
});

describe("the token sets of a stylesheet", () => {
  const css = `
:root,
[data-theme] {
    /* the same in either scheme */
    --radius: 1rem;
    --love: red;
}
:root,
.light {
    --background: white;
}
.dark {
    --background: black;
    --love: pink;
}`;

  it("reads one rule's custom properties, comments left out", () => {
    expect(tokenBlock(css, /\.dark/)).toEqual({ background: "black", love: "pink" });
    expect(() => tokenBlock(css, /\.sepia/)).toThrow(/no/);
  });

  it("wears the scheme-independent tokens, then the scheme's set, then a theme's own", () => {
    expect(wornTokens(css, "light")).toEqual({ radius: "1rem", love: "red", background: "white" });
    expect(wornTokens(css, "dark", { radius: "0" })).toEqual({ radius: "0", love: "pink", background: "black" });
  });
});
