// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CommandDialogProps, SurfaceDayMark, SurfaceDaylogItem } from "@lifeline/core";

// The Daylog and the day marks as the Apps would report them: the providers are the other Modules, not under test here.
let items: SurfaceDaylogItem[] = [];
let marks: Record<string, SurfaceDayMark> = {};
let read = true;
vi.mock("@lifeline/core", async (actual) => ({
  ...(await actual<typeof import("@lifeline/core")>()),
  useDaylog: () => items,
  useLiveQuery: () => read,
  useDayMark: (date: string) => marks[date] ?? null,
  appById: () => ({ title: "Mood" }),
}));

import { DayStrip } from "./DayStrip";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;

let root: Root | null = null;
afterEach(() => {
  items = [];
  marks = {};
  read = true;
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const render = (date: string, today: string, body = "") => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<DayStrip date={date} today={today} body={body} />));
  return host;
};
const toggle = (host: HTMLElement) => host.querySelector<HTMLButtonElement>("button[aria-expanded]");
const line = (n: number): SurfaceDaylogItem => ({ key: `tasks/${n}`, appId: "tasks", kind: "Completed", title: `Task ${n}`, href: `/app/tasks/${n}` });

/** What happened under a Day's date (ADR 0144). */
describe("DayStrip · What happened", () => {
  it("is folded with its count, and unfolds to the Daylog's lines, each leading to its source", () => {
    items = [line(1), line(2)];
    const host = render("2026-10-03", "2026-10-03");
    const button = toggle(host)!;
    expect(button.textContent).toBe("What happened · 2");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelectorAll("li")).toHaveLength(0);
    act(() => button.click());
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect([...host.querySelectorAll("li a")].map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["CompletedTask 1", "/app/tasks/1"],
      ["CompletedTask 2", "/app/tasks/2"],
    ]);
  });

  it("says so with nothing recorded, and offers nothing to unfold", () => {
    items = [];
    const host = render("2026-10-03", "2026-10-03");
    expect(toggle(host)).toBeNull();
    expect(host.textContent).toContain("Nothing recorded this day");
  });

  it("shows no such words until the store has been read, but holds their place", () => {
    read = false;
    const words = [...render("2026-10-03", "2026-10-03").querySelectorAll("span")].find((s) => s.textContent === "Nothing recorded this day")!;
    expect(words.className).toContain("invisible");
  });

  it("says nothing is planned on an empty day still ahead", () => {
    const host = render("2026-10-04", "2026-10-03");
    expect(toggle(host)).toBeNull();
    expect(host.textContent).toContain("Nothing planned this day");
  });

  it("is named Planned on a day still ahead", () => {
    items = [line(1)];
    const host = render("2026-10-04", "2026-10-03");
    expect(toggle(host)!.textContent).toBe("Planned · 1");
  });
});

/** Stands in for the App's own dialog: says which date it was opened on, and closes. */
function MarkDialog({ open, onOpenChange, initial }: CommandDialogProps) {
  return open ? (
    <div role="dialog">
      opened on {String(initial?.date)}
      <button type="button" onClick={() => onOpenChange(false)}>
        Close
      </button>
    </div>
  ) : null;
}
const moodMark = (label: string, color?: string): SurfaceDayMark => ({ appId: "mood", label, color, open: { dialog: MarkDialog, initial: { date: "2026-10-03" } } });
const markButton = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => !b.hasAttribute("aria-expanded")) ?? null;

/** The Day's Mood under its date, through the day mark (ADR 0144). */
describe("DayStrip · the day mark", () => {
  it("shows the Day's Mood with its name and colour", () => {
    marks = { "2026-10-03": moodMark("😄 Great", "var(--chart-green)") };
    const button = markButton(render("2026-10-03", "2026-10-03"))!;
    expect(button.textContent).toBe("Mood: 😄 Great");
    expect(button.querySelector<HTMLElement>("[data-mark-colour]")!.style.background).toBe("var(--chart-green)");
  });

  it("reads as the App's word, with no colour, when the Day has none", () => {
    marks = { "2026-10-03": moodMark("Mood") };
    const button = markButton(render("2026-10-03", "2026-10-03"))!;
    expect(button.textContent).toBe("Mood");
    expect(button.querySelector("[data-mark-colour]")).toBeNull();
  });

  it("opens the App's own dialog on that date when tapped, and closes it again", () => {
    marks = { "2026-10-03": moodMark("Mood") };
    const host = render("2026-10-03", "2026-10-03");
    expect(document.querySelector("[role=dialog]")).toBeNull();
    act(() => markButton(host)!.click());
    expect(document.querySelector("[role=dialog]")!.textContent).toContain("opened on 2026-10-03");
    act(() => document.querySelector<HTMLButtonElement>("[role=dialog] button")!.click());
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });

  it("is not offered when no App marks the date", () => {
    items = [];
    expect(markButton(render("2026-10-03", "2026-10-03"))).toBeNull();
  });

  it("is not offered on a day still ahead, whatever an App says", () => {
    marks = { "2026-10-04": moodMark("Mood") };
    expect(markButton(render("2026-10-04", "2026-10-03"))).toBeNull();
  });
});

describe("DayStrip · words", () => {
  it("says how many words the Day holds", () => {
    items = [];
    expect(render("2026-10-03", "2026-10-03", "### A heading\nRain all day.").textContent).toContain("3 words");
  });

  it("says one word in the singular", () => {
    items = [];
    expect(render("2026-10-03", "2026-10-03", "Rain").textContent).toContain("1 word");
    expect(document.body.textContent).not.toContain("1 words");
  });
});
