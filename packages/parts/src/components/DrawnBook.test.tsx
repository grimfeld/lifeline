// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { act } from "react";
import { DrawnBook } from "./DrawnBook";
import { show } from "../testing";

/** A Gallery's drawn book (#806): its cover on a book, or a dashed outline with its title when there is none to show. */

const drawing = () => document.querySelector<HTMLElement>("[data-drawn-book]")!;

describe("DrawnBook", () => {
  it("draws the real cover, hidden from screen readers", async () => {
    await show(<DrawnBook title="Dune" coverUrl="https://covers.example/dune.jpg" type="book" size={600} />);
    expect(drawing().getAttribute("aria-hidden")).toBe("true");
    expect(drawing().querySelector("img")?.getAttribute("src")).toBe("https://covers.example/dune.jpg");
    expect(drawing().dataset.cover).toBe("shown");
  });

  it("a work with no cover shows the dashed outline with its title", async () => {
    await show(<DrawnBook title="Dune" coverUrl="" type="book" size={0} />);
    expect(drawing().querySelector("img")).toBeNull();
    expect(drawing().dataset.cover).toBe("outline");
    expect(drawing().textContent).toContain("Dune");
  });

  it("a cover that fails to load shows the same outline", async () => {
    await show(<DrawnBook title="Dune" coverUrl="https://covers.example/gone.jpg" type="manga" size={10} />);
    act(() => {
      drawing().querySelector("img")!.dispatchEvent(new Event("error"));
    });
    expect(drawing().querySelector("img")).toBeNull();
    expect(drawing().dataset.cover).toBe("outline");
    expect(drawing().textContent).toContain("Dune");
  });

  it("its page edges are as thick as its size says, and its medium is on it", async () => {
    await show(<DrawnBook title="Dune" coverUrl="" type="manga" size={1150} />);
    expect(drawing().dataset.type).toBe("manga");
    expect(drawing().querySelector<HTMLElement>("[data-page-edges]")!.style.width).toBe("14px");
  });
});
