import { describe, expect, it } from "vitest";
import { dayPath } from "./href";

describe("a Day's route", () => {
  it("opens the Journal at that date", () => {
    expect(dayPath("2024-03-09")).toBe("/app/journal?d=2024-03-09");
  });

  it("is the bare Journal for today, as the Journal's own links are", () => {
    expect(dayPath("2024-03-09", "2024-03-09")).toBe("/app/journal");
    expect(dayPath("2024-03-08", "2024-03-09")).toBe("/app/journal?d=2024-03-08");
  });
});
