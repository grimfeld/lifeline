import { describe, expect, it } from "vitest";
import { dayPath } from "./href";

describe("a Day's route", () => {
  it("opens the Journal at that date", () => {
    expect(dayPath("2024-03-09")).toBe("/app/journal?d=2024-03-09");
  });
});
