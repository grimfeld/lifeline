// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LinkIndex } from "@lifeline/core";
vi.mock("./DaylogBlock", () => ({ DaylogBlock: () => null }));
vi.mock("./AttachmentImage", () => ({ AttachmentImage: () => null }));
vi.mock("./openDocument", () => ({ useOpenDocument: () => () => {}, useOpenLinkRef: () => () => {} }));
const toasts = vi.hoisted(() => [] as { message: string; undo: () => void }[]);
const errors = vi.hoisted(() => [] as string[]);
vi.mock("@lifeline/ui", async (actual) => ({
  ...(await actual<typeof import("@lifeline/ui")>()),
  toast: {
    success: (message: string, o: { action: { onClick: () => void } }) => toasts.push({ message, undo: o.action.onClick }),
    error: (message: string, o?: { description?: string }) => errors.push(`${message} — ${o?.description ?? ""}`),
  },
}));

import { MarkdownView } from "./MarkdownViewImpl";
import { tickTask, toggleTaskAt, untickTask, type BodyUpdate, type TaskPlace } from "./taskTick";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

/** Where the n-th box reading mode draws hands on its task, or null when it draws no such box. */
function placeOf(body: string, n: number): TaskPlace | null {
  act(() => root?.unmount());
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  let at: TaskPlace | null = null;
  act(() => root!.render(<MarkdownView body={body} index={{} as LinkIndex} onToggleTask={(p) => (at = p)} />));
  const box = host.querySelectorAll<HTMLElement>("[data-task]")[n];
  if (box) act(() => box.click());
  return at;
}

/** Ticks the n-th task drawn, as a click on its box does. */
function toggleNth(body: string, n: number): { body: string; checked: boolean } | null {
  const at = placeOf(body, n);
  const toggled = at && toggleTaskAt(body, at);
  return toggled ? { body: toggled.body, checked: toggled.box.checked } : null;
}

/** The cases of a tick by the n-th box drawn: the parse that draws it names its line. */
describe("toggleTaskAt, on the n-th box drawn", () => {
  it("ticks the n-th task and changes only its line", () => {
    const body = "Intro\n\n- [ ] one\n- [ ] two\n- [x] three\n";
    expect(toggleNth(body, 1)).toEqual({ body: "Intro\n\n- [ ] one\n- [x] two\n- [x] three\n", checked: true });
  });

  it("counts lines as the parser does: a lone \\r ends one, and a leading byte order mark is no column", () => {
    expect(toggleNth("intro\rmore\n\n- [ ] a\n- [ ] b", 0)?.body).toBe("intro\rmore\n\n- [x] a\n- [ ] b");
    expect(toggleNth("- [ ] a\r- [ ] b", 1)?.body).toBe("- [ ] a\r- [x] b");
    expect(toggleNth("\uFEFF- [ ] a\n- [ ] b", 0)?.body).toBe("\uFEFF- [x] a\n- [ ] b");
  });

  it("unticks a ticked one, whatever case its x", () => {
    expect(toggleNth("- [X] done\n* [x] also", 0)).toEqual({ body: "- [ ] done\n* [x] also", checked: false });
    expect(toggleNth("- [X] done\n* [x] also", 1)).toEqual({ body: "- [X] done\n* [ ] also", checked: false });
  });

  it("counts nested, ordered and plus-marked tasks in order", () => {
    const body = "1. [ ] a\n   - [ ] b\n+ [ ] c\n2) [ ] d";
    expect(toggleNth(body, 1)?.body).toBe("1. [ ] a\n   - [x] b\n+ [ ] c\n2) [ ] d");
    expect(toggleNth(body, 3)?.body).toBe("1. [ ] a\n   - [ ] b\n+ [ ] c\n2) [x] d");
  });

  it("ticks a task inside a quote", () => {
    const body = "- [ ] first\n> quoted:\n> - [ ] in a quote\n>> - [ ] deeper";
    expect(toggleNth(body, 1)?.body).toBe("- [ ] first\n> quoted:\n> - [x] in a quote\n>> - [ ] deeper");
    expect(toggleNth(body, 2)?.body).toBe("- [ ] first\n> quoted:\n> - [ ] in a quote\n>> - [x] deeper");
  });

  it("skips what looks like a task inside code", () => {
    const body = "```\n- [ ] not a task\n```\n~~~~md\n- [ ] nor this\n~~~\n- [ ] still code\n~~~~\n> ```\n> - [ ] quoted code\n> ```\n- [ ] the real one `- [ ] inline`";
    expect(toggleNth(body, 0)?.body).toBe(body.replace("- [ ] the real one", "- [x] the real one"));
    expect(toggleNth(body, 1)).toBeNull();
  });

  it("skips the frontmatter", () => {
    const body = "---\nnote: \"- [ ] not one\"\n---\n- [ ] one";
    expect(toggleNth(body, 0)?.body).toBe("---\nnote: \"- [ ] not one\"\n---\n- [x] one");
  });

  it("is null past the last task, and a bare box with no text is no task", () => {
    expect(toggleNth("- [ ]\n- [ ] one", 1)).toBeNull();
    expect(toggleNth("- [ ] one", 1)).toBeNull();
  });

  it("keeps Windows line ends", () => {
    expect(toggleNth("- [ ] a\r\n- [ ] b\r\n", 1)?.body).toBe("- [ ] a\r\n- [x] b\r\n");
  });
});

it("reads a long run of quote marks and tabs in linear time", () => {
  const start = performance.now();
  expect(toggleTaskAt("-" + " >".repeat(50_000) + "x", { line: 0, column: 0 })).toBeNull();
  expect(toggleTaskAt("1." + "\t\n>".repeat(50_000) + "x", { line: 0, column: 0 })).toBeNull();
  expect(performance.now() - start).toBeLessThan(1000);
});

it("is null where no task starts", () => {
  expect(toggleTaskAt("- [ ] a", { line: 1, column: 0 })).toBeNull();
  expect(toggleTaskAt("- [ ] a", { line: 0, column: 9 })).toBeNull();
  expect(toggleTaskAt("words [ ] a", { line: 0, column: 0 })).toBeNull();
});

/** A body held the way a page holds it, written through updates worked out from it at write time. */
function held(initial: string) {
  const state = { body: initial, writes: 0 };
  const write = (update: BodyUpdate) => {
    const next = update(state.body);
    if (next === null) return;
    state.body = next;
    state.writes++;
  };
  return { state, write };
}

describe("tickTask", () => {
  it("writes the ticked body and offers Undo, which unticks that task in the body as it is by then", async () => {
    const { state, write } = held("- [ ] a\n- [ ] b");
    await tickTask({ line: 1, column: 0 }, write);
    expect(state.body).toBe("- [ ] a\n- [x] b");
    expect(toasts.at(-1)?.message).toBe("Task ticked");
    state.body = "- [ ] a\n- [x] b\nmore";
    toasts.at(-1)!.undo();
    expect(state.body).toBe("- [ ] a\n- [ ] b\nmore");
  });
  it("says so when it unticks, and writes nothing when there is no such task", async () => {
    const { state, write } = held("- [x] a");
    await tickTask({ line: 0, column: 0 }, write);
    expect(toasts.at(-1)?.message).toBe("Task unticked");
    const offered = toasts.length;
    await tickTask({ line: 3, column: 0 }, write);
    expect(state.writes).toBe(1);
    expect(toasts.length).toBe(offered);
  });
  it("works the tick out from the body as it is written, so two quick ticks keep both", async () => {
    const { state, write } = held("- [ ] a\n- [ ] b");
    await tickTask({ line: 0, column: 0 }, write);
    await tickTask({ line: 1, column: 0 }, write);
    expect(state.body).toBe("- [x] a\n- [x] b");
  });
  it("flips back the line it wrote when a task was added above it since", async () => {
    const { state, write } = held("- [ ] a\n- [ ] b");
    await tickTask({ line: 1, column: 0 }, write);
    state.body = "- [x] new\n- [ ] a\n- [x] b";
    toasts.at(-1)!.undo();
    expect(state.body).toBe("- [x] new\n- [ ] a\n- [ ] b");
  });
  it("writes nothing on Undo when the task was flipped back already, or changed", async () => {
    const { state, write } = held("- [ ] a\n- [ ] b");
    await tickTask({ line: 0, column: 0 }, write);
    state.body = "- [ ] a\n- [ ] b";
    toasts.at(-1)!.undo();
    state.body = "- [x] a, said otherwise\n- [ ] b";
    toasts.at(-1)!.undo();
    expect(state.body).toBe("- [x] a, said otherwise\n- [ ] b");
    expect(state.writes).toBe(1);
  });
});

describe("tickTask, when the write fails", () => {
  it("says the tick failed, once, and offers no Undo", async () => {
    const offered = toasts.length;
    errors.length = 0;
    await tickTask({ line: 0, column: 0 }, () => Promise.reject(new Error("offline")));
    expect(toasts.length).toBe(offered);
    expect(errors).toEqual(["Couldn’t tick that task — offline"]);
  });
  it("says the Undo failed when its write does", async () => {
    const { write } = held("- [ ] a");
    let failing = false;
    await tickTask({ line: 0, column: 0 }, (update) => (failing ? Promise.reject(new Error("offline")) : write(update)));
    errors.length = 0;
    failing = true;
    toasts.at(-1)!.undo();
    await vi.waitFor(() => expect(errors).toEqual(["Couldn’t undo that tick — offline"]));
  });
});

describe("untickTask", () => {
  it("leaves a body where two lines read as the one it wrote", () => {
    expect(untickTask("- [x] a\n- [x] a", { line: 5, mark: 3, text: "- [x] a", checked: true })).toBeNull();
  });
});
