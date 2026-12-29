// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LinkIndex } from "@lifeline/core";
// No link in these bodies, so the index is never read. A drawn block shows its date; the real one reads every App's Daylog.
vi.mock("./DaylogBlock", () => ({ DaylogBlock: ({ date, apps }: { date: string; apps?: string[] }) => <div data-daylog>{[date, ...(apps ?? [])].join(" ")}</div> }));
vi.mock("./AttachmentImage", () => ({ AttachmentImage: () => null }));
const openRef = vi.hoisted(() => vi.fn());
vi.mock("./openDocument", () => ({ useOpenDocument: () => () => {}, useOpenLinkRef: () => openRef }));

import { MarkdownView } from "./MarkdownViewImpl";
import { toggleTaskAt, type TaskPlace } from "./taskTick";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const DAY = "2026-10-03";
const drawn = (body: string, hideOwnDaylog: boolean) => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<MarkdownView body={body} index={{} as LinkIndex} docDate={DAY} hideOwnDaylog={hideOwnDaylog} />));
  return [...host.querySelectorAll("[data-daylog]")].map((el) => el.textContent);
};

/** Reading mode on a Day's page leaves out its own plain daylog block (ADR 0144). */
describe("MarkdownView with hideOwnDaylog", () => {
  const plain = "```daylog\n```";
  it("leaves out a plain block", () => expect(drawn(`${plain}\n\nwords`, true)).toEqual([]));
  it("draws it without the option", () => expect(drawn(`${plain}\n\nwords`, false)).toEqual([DAY]));
  it("draws blocks naming another date or some Apps, and leaves out both plain ones", () =>
    expect(drawn(`${plain}\n\n\`\`\`daylog\ndate: 2026-10-02\n\`\`\`\n\n${plain}\n\n\`\`\`daylog\napps: tasks\n\`\`\``, true)).toEqual(["2026-10-02", `${DAY} tasks`]));
});

/**
 * A link is followed in reading mode as in writing (`useOpenLinkRef`): one with no page in
 * the index is looked up in the store first, then offers what to make of it (#907).
 */
describe("MarkdownView on a link with no page", () => {
  it("follows it as the editor does when clicked", () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const index = { resolve: (name: string) => ({ kind: "unresolved", name }) } as unknown as LinkIndex;
    act(() => root!.render(<MarkdownView body="Lunch with [[Léa Martin]]" index={index} />));
    act(() => host.querySelector<HTMLElement>("a.wikilink-unresolved")!.click());
    expect(openRef).toHaveBeenCalledWith({ kind: "unresolved", name: "Léa Martin" }, "Léa Martin");
  });
});

const boxes = (body: string, onToggleTask?: (at: TaskPlace) => void) => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<MarkdownView body={body} index={{} as LinkIndex} onToggleTask={onToggleTask} />));
  return host;
};

/** Reading mode ticks a task where the page may be written: the box names its task, and where it starts in the body. */
describe("MarkdownView's tasks", () => {
  const body = "---\nx: 1\n---\n- [ ]\n- [ ] one\n  - sub\n\n```\n- [ ] code\n```\n\n> - [x] quoted **two**\n\n1. [ ] three";
  it("hands its task's place to onToggleTask, the frontmatter's lines counted, which toggleTaskAt ticks", () => {
    const tick = vi.fn();
    const host = boxes(body, tick);
    const all = [...host.querySelectorAll<HTMLElement>("[role=checkbox]")];
    expect(all.map((b) => [b.getAttribute("aria-label"), b.getAttribute("aria-checked")])).toEqual([
      ["one", "false"],
      ["quoted two", "true"],
      ["three", "false"],
    ]);
    act(() => all[1]!.click());
    expect(tick).toHaveBeenCalledWith({ line: 11, mark: 5, text: "> - [x] quoted **two**" });
    expect(toggleTaskAt(body, tick.mock.lastCall![0])?.body).toBe(body.replace("> - [x] quoted", "> - [ ] quoted"));
    act(() => all[2]!.click());
    expect(toggleTaskAt(body, tick.mock.lastCall![0])?.body).toBe(body.replace("1. [ ] three", "1. [x] three"));
  });
  it("draws them disabled when the page is not written here", () => {
    const host = boxes(body);
    expect(host.querySelector("[role=checkbox]")).toBeNull();
    expect([...host.querySelectorAll("input[type=checkbox]")].every((b) => (b as HTMLInputElement).disabled)).toBe(true);
  });
});
