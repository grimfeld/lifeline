import { describe, expect, it } from "vitest";
import { PAD_MAX_CENTS, pressPad, type PadKey } from "./pad";

/** The amount typed on the pad (spec #948): cents fill from the right, a 00 key, a key that rubs out the last digit. */
const typed = (keys: PadKey[], from = 0) => keys.reduce(pressPad, from);

describe("pressPad", () => {
  it("fills cents from the right: 1, 2, 5, 0 reads 12.50", () => {
    expect(typed(["1"])).toBe(1);
    expect(typed(["1", "2"])).toBe(12);
    expect(typed(["1", "2", "5"])).toBe(125);
    expect(typed(["1", "2", "5", "0"])).toBe(1_250);
  });

  it("adds two zeros with 00", () => {
    expect(typed(["4", "00"])).toBe(400);
    expect(typed(["1", "2", "00"])).toBe(1_200);
  });

  it("types nothing with a zero or 00 before any other digit", () => {
    expect(typed(["0"])).toBe(0);
    expect(typed(["00", "0", "7"])).toBe(7);
  });

  it("rubs out the last digit, down to nothing", () => {
    expect(typed(["back"], 1_250)).toBe(125);
    expect(typed(["back", "back", "back"], 1_250)).toBe(1);
    expect(typed(["back", "back"], 7)).toBe(0);
  });

  it("stops taking digits once the amount is as long as it can be", () => {
    expect(PAD_MAX_CENTS).toBe(99_999_999);
    expect(typed(["9"], PAD_MAX_CENTS)).toBe(PAD_MAX_CENTS);
    expect(typed(["00"], 1_234_567)).toBe(1_234_567);
    expect(typed(["0"], 1_234_567)).toBe(12_345_670);
    expect(typed(["back"], PAD_MAX_CENTS)).toBe(9_999_999);
  });
});
