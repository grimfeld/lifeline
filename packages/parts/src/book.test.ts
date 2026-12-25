import { describe, expect, it } from "vitest";
import { bookThickness, STANDARD_THICKNESS } from "./book";

/** A drawn book's page edges (#806): thicker when the work is longer, from its stored size in its medium's unit. */
describe("bookThickness", () => {
  it.each(["book", "comic", "manga"] as const)("a %s with no stored size gets the standard thickness", (type) => {
    expect(bookThickness(0, type)).toBe(STANDARD_THICKNESS);
  });

  it("a short book is thinner than the standard, but still shows its pages", () => {
    expect(bookThickness(60, "book")).toBe(3);
  });

  it("a 300-page book is about the standard", () => {
    expect(bookThickness(300, "book")).toBe(7);
  });

  it("a longer work is thicker", () => {
    expect(bookThickness(800, "book")).toBeGreaterThan(bookThickness(300, "book"));
    expect(bookThickness(12, "comic")).toBeGreaterThan(bookThickness(2, "comic"));
  });

  it("a very long work stops at the thickest a tile draws: a 1,150-chapter manga, a 5,000-page book", () => {
    expect(bookThickness(1150, "manga")).toBe(14);
    expect(bookThickness(5000, "book")).toBe(14);
  });

  it("a size that isn't a count (negative, not a number) is treated as none", () => {
    expect(bookThickness(-4, "book")).toBe(STANDARD_THICKNESS);
    expect(bookThickness(Number.NaN, "book")).toBe(STANDARD_THICKNESS);
  });
});
