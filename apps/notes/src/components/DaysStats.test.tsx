// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DaysStats } from "./DaysStats";
import { writtenDates } from "../domain/written";
import type { Note } from "../domain/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const note = (title: string, body: string) => ({ id: title, type: "daily", title, body }) as Note;

/** Each figure as "label: value". */
function figures(dailies: Note[], today: string) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<DaysStats dailies={dailies} written={writtenDates(dailies)} today={today} />));
  return [...host.querySelectorAll("dt")].map((dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`);
}

describe("Beside Days", () => {
  it("shows the writing streak and the words of the last twelve months, today included", () => {
    const dailies = [
      // A year and a day ago to the date: out.
      note("2025-12-29", "far too long ago"),
      // The first day of the twelve months.
      note("2025-12-30", "one two three"),
      note("2026-12-27", "four five"),
      note("2026-12-28", "six"),
      // Ahead of today: not yet part of the twelve months.
      note("2026-12-30", "tomorrow"),
    ];
    expect(figures(dailies, "2026-12-29")).toEqual(["Streak: 2 days", "Words, last 12 months: 6"]);
  });

  it("counts one day as one day", () => {
    expect(figures([note("2026-12-29", "word")], "2026-12-29")[0]).toBe("Streak: 1 day");
  });
});
