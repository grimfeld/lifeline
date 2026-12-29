// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SurfaceDaylogItem } from "@lifeline/core";

// The Daylog as the Apps would report it: the providers are the other Modules, not under test here.
let items: SurfaceDaylogItem[] = [];
vi.mock("@lifeline/core", async (actual) => ({ ...(await actual<typeof import("@lifeline/core")>()), useDaylog: () => items }));

import { DayStrip } from "./DayStrip";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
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

  it("is named Planned on a day still ahead", () => {
    items = [line(1)];
    const host = render("2026-10-04", "2026-10-03");
    expect(toggle(host)!.textContent).toBe("Planned · 1");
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
