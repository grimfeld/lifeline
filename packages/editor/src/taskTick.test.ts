import { describe, expect, it, vi } from "vitest";
import { tickTask, toggleTaskAt } from "./taskTick";

describe("toggleTaskAt", () => {
  it("ticks the n-th task and changes only its line", () => {
    const body = "Intro\n\n- [ ] one\n- [ ] two\n- [x] three\n";
    expect(toggleTaskAt(body, 1)).toEqual({ body: "Intro\n\n- [ ] one\n- [x] two\n- [x] three\n", checked: true });
  });

  it("unticks a ticked one, whatever case its x", () => {
    expect(toggleTaskAt("- [X] done\n* [x] also", 0)).toEqual({ body: "- [ ] done\n* [x] also", checked: false });
    expect(toggleTaskAt("- [X] done\n* [x] also", 1)).toEqual({ body: "- [X] done\n* [ ] also", checked: false });
  });

  it("counts nested, ordered and plus-marked tasks in order", () => {
    const body = "1. [ ] a\n   - [ ] b\n+ [ ] c\n2) [ ] d";
    expect(toggleTaskAt(body, 1)?.body).toBe("1. [ ] a\n   - [x] b\n+ [ ] c\n2) [ ] d");
    expect(toggleTaskAt(body, 3)?.body).toBe("1. [ ] a\n   - [ ] b\n+ [ ] c\n2) [x] d");
  });

  it("ticks a task inside a quote", () => {
    const body = "- [ ] first\n> quoted:\n> - [ ] in a quote\n>> - [ ] deeper";
    expect(toggleTaskAt(body, 1)?.body).toBe("- [ ] first\n> quoted:\n> - [x] in a quote\n>> - [ ] deeper");
    expect(toggleTaskAt(body, 2)?.body).toBe("- [ ] first\n> quoted:\n> - [ ] in a quote\n>> - [x] deeper");
  });

  it("skips what looks like a task inside code", () => {
    const body = "```\n- [ ] not a task\n```\n~~~~md\n- [ ] nor this\n~~~\n- [ ] still code\n~~~~\n> ```\n> - [ ] quoted code\n> ```\n- [ ] the real one `- [ ] inline`";
    expect(toggleTaskAt(body, 0)?.body).toBe(body.replace("- [ ] the real one", "- [x] the real one"));
    expect(toggleTaskAt(body, 1)).toBeNull();
  });

  it("skips the frontmatter", () => {
    const body = "---\nnote: \"- [ ] not one\"\n---\n- [ ] one";
    expect(toggleTaskAt(body, 0)?.body).toBe("---\nnote: \"- [ ] not one\"\n---\n- [x] one");
  });

  it("is null past the last task, and a bare box with no text is no task", () => {
    expect(toggleTaskAt("- [ ]\n- [ ] one", 1)).toBeNull();
    expect(toggleTaskAt("- [ ] one", 1)).toBeNull();
  });

  it("keeps Windows line ends", () => {
    expect(toggleTaskAt("- [ ] a\r\n- [ ] b\r\n", 1)?.body).toBe("- [ ] a\r\n- [x] b\r\n");
  });
});

const toasts = vi.hoisted(() => [] as { message: string; undo: () => void }[]);
vi.mock("@lifeline/ui", () => ({ toast: { success: (message: string, o: { action: { onClick: () => void } }) => toasts.push({ message, undo: o.action.onClick }) } }));

it("reads a long run of quote marks and tabs in linear time", () => {
  const start = performance.now();
  expect(toggleTaskAt(">" + "\t>".repeat(50_000) + "x", 0)).toBeNull();
  expect(toggleTaskAt(">\t".repeat(50_000) + "x", 0)).toBeNull();
  expect(performance.now() - start).toBeLessThan(1000);
});

describe("tickTask", () => {
  it("writes the ticked body and offers Undo, which unticks that task in the body as it is by then", () => {
    let body = "- [ ] a\n- [ ] b";
    const write = (next: string) => (body = next);
    tickTask(1, () => body, write);
    expect(body).toBe("- [ ] a\n- [x] b");
    expect(toasts.at(-1)?.message).toBe("Task ticked");
    body = "- [ ] a\n- [x] b\nmore";
    toasts.at(-1)!.undo();
    expect(body).toBe("- [ ] a\n- [ ] b\nmore");
  });
  it("says so when it unticks, and writes nothing when there is no such task", () => {
    let body = "- [x] a";
    const write = vi.fn((next: string) => (body = next));
    tickTask(0, () => body, write);
    expect(toasts.at(-1)?.message).toBe("Task unticked");
    tickTask(3, () => body, write);
    expect(write).toHaveBeenCalledTimes(1);
  });
});
