// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { act } from "react";
import { DrawnCase } from "./DrawnCase";
import { show } from "../testing";

/** The Arcade's game case (#813): the real cover in its case, or a dashed outline of the case with the title. */

const drawn = () => document.querySelector<HTMLElement>("[data-drawn-case]")!;

describe("DrawnCase", () => {
  it("draws the real cover in its case, hidden from screen readers", async () => {
    await show(<DrawnCase title="Outer Wilds" coverUrl="https://covers.example/wilds.jpg" />);
    expect(drawn().getAttribute("aria-hidden")).toBe("true");
    expect(drawn().querySelector("img")?.getAttribute("src")).toBe("https://covers.example/wilds.jpg");
    expect(drawn().dataset.cover).toBe("shown");
  });

  it("with no cover, or one that fails to load, the dashed outline with its title", async () => {
    await show(<DrawnCase title="Outer Wilds" coverUrl="" />);
    expect(drawn().dataset.cover).toBe("outline");
    expect(drawn().textContent).toContain("Outer Wilds");
    await show(<DrawnCase title="Celeste" coverUrl="https://covers.example/gone.jpg" />);
    act(() => {
      drawn().querySelector("img")!.dispatchEvent(new Event("error"));
    });
    expect(drawn().querySelector("img")).toBeNull();
    expect(drawn().dataset.cover).toBe("outline");
    expect(drawn().textContent).toContain("Celeste");
  });
});
