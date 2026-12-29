import { beforeAll, describe, expect, it, vi } from "vitest";
import { EditorState } from "@codemirror/state";
import { ensureSyntaxTree } from "@codemirror/language";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
// The widgets' React views pull the UI barrel (and leaflet, which wants a window); the fields under test never render them.
vi.mock("./DaylogBlock", () => ({ DaylogBlock: () => null }));
vi.mock("./AttachmentImage", () => ({ AttachmentImage: () => null }));

import { affectsEmbeds, contextField, daylogField, focusedField, keepHiddenDaylog, proseAt, setFocused } from "./editorExtensions";

const stateOf = (doc: string) => {
  const state = EditorState.create({ doc, extensions: [markdown({ base: markdownLanguage }), contextField, focusedField, daylogField] });
  ensureSyntaxTree(state, state.doc.length, 5000);
  return state;
};

// The Markdown parse is slow on a loaded machine: 20 s, not 5 s, so parallel `pnpm check` runs don't time it out (#644).
const PARSE_TIMEOUT = 20_000;

describe("proseAt", { timeout: PARSE_TIMEOUT }, () => {
  const doc = "a [[x]] `[[y]]`\n\n```\n[[z]]\n```\n\n# Head #t\n\nend #u";
  let state: EditorState;
  beforeAll(() => {
    state = stateOf(doc);
  }, PARSE_TIMEOUT);
  it("is prose for a plain link", () => expect(proseAt(state, doc.indexOf("[[x"))).toBe(true));
  it("is not prose inside inline code", () => expect(proseAt(state, doc.indexOf("[[y"))).toBe(false));
  it("is not prose inside a fence", () => expect(proseAt(state, doc.indexOf("[[z"))).toBe(false));
  it("keeps tags off heading lines", () => {
    expect(proseAt(state, doc.indexOf("#t"), true)).toBe(false);
    expect(proseAt(state, doc.indexOf("#u"), true)).toBe(true);
  });
});

describe("daylogField", () => {
  const doc = "intro line\n\n```daylog\ndate: 2026-10-03\n```\n\nafter";
  const focused = (s: EditorState) => s.update({ effects: setFocused.of(true) }).state;

  it("keeps its value while the cursor moves outside a block", () => {
    const s0 = focused(stateOf(doc));
    const s1 = s0.update({ selection: { anchor: 3 } }).state;
    const s2 = s1.update({ selection: { anchor: doc.length - 1 } }).state;
    expect(s1.field(daylogField)).toBe(s0.field(daylogField));
    expect(s2.field(daylogField)).toBe(s0.field(daylogField));
  });

  it("rebuilds when the cursor enters a block, and shows its source", () => {
    const s0 = focused(stateOf(doc));
    const s1 = s0.update({ selection: { anchor: doc.indexOf("date") } }).state;
    expect(s1.field(daylogField)).not.toBe(s0.field(daylogField));
    expect(s0.field(daylogField).deco.size).toBe(1);
    expect(s1.field(daylogField).deco.size).toBe(0);
  });
});

describe("affectsEmbeds", () => {
  const doc = "plain line\n![[cat.png]] caption\nmore";
  const s = stateOf(doc);
  it("is false for ordinary typing away from an embed", () => {
    expect(affectsEmbeds(s.update({ changes: { from: 2, insert: "x" } }))).toBe(false);
  });
  it("is true for typing on an embed's line", () => {
    expect(affectsEmbeds(s.update({ changes: { from: doc.indexOf("caption"), insert: "x" } }))).toBe(true);
  });
  it("is true for a bracket or a line break", () => {
    expect(affectsEmbeds(s.update({ changes: { from: 2, insert: "[" } }))).toBe(true);
    expect(affectsEmbeds(s.update({ changes: { from: 2, insert: "\n" } }))).toBe(true);
  });
});

describe("daylogField on a Day's page that leaves out its own Daylog (ADR 0144)", () => {
  const DAY = "2026-10-03";
  const drawn = (doc: string, hideOwnDaylog: boolean) => {
    const ctx = { docDate: DAY, hideOwnDaylog, openRef: () => {}, peekRef: () => {} };
    const state = EditorState.create({ doc, extensions: [markdown({ base: markdownLanguage }), contextField.init(() => ctx), focusedField, daylogField] });
    const widgets: string[] = [];
    state.field(daylogField).deco.between(0, doc.length, (from, _to, d) => {
      if (d.spec.widget) widgets.push(doc.slice(from, from + 40));
    });
    return widgets.length;
  };
  /** The text each replace decoration with no widget covers: what is left out altogether. */
  const hidden = (doc: string, hideOwnDaylog: boolean) => {
    const ctx = { docDate: DAY, hideOwnDaylog, openRef: () => {}, peekRef: () => {} };
    const state = EditorState.create({ doc, extensions: [markdown({ base: markdownLanguage }), contextField.init(() => ctx), focusedField, daylogField] });
    const covered: string[] = [];
    state.field(daylogField).deco.between(0, doc.length, (from, to, d) => {
      if (!d.spec.widget) covered.push(doc.slice(from, to));
    });
    return covered;
  };
  const plain = "```daylog\n```";
  const other = "```daylog\ndate: 2026-10-02\n```";
  const apps = "```daylog\napps: tasks\n```";

  it("leaves out a plain block", () => {
    expect(drawn(`${plain}\n\nwords`, true)).toBe(0);
    expect(hidden(`${plain}\n\nwords`, true)).toEqual([plain]);
  });
  it("hides only the plain block's range when a later ```js block follows, keeping the words between", () => {
    expect(hidden(`${plain}\n\nRain all day.\n\n\`\`\`js\nx\n\`\`\``, true)).toEqual([plain]);
  });
  it("still draws a plain block where the option is off", () => expect(drawn(`${plain}\n\nwords`, false)).toBe(1));
  it("draws a block with another date", () => expect(drawn(`${other}\n\nwords`, true)).toBe(1));
  it("draws a block with Apps", () => expect(drawn(`${apps}\n\nwords`, true)).toBe(1));
  it("leaves out both plain blocks of one Day, and draws the others", () => expect(drawn(`${plain}\n\na\n\n${other}\n\nb\n\n${plain}\n\n${apps}`, true)).toBe(2));
});

describe("keepHiddenDaylog", () => {
  const doc = "```daylog\n```\nRain";
  /** The text after a backward delete of `from`–`to` with the caret at `to`, in a focused editor. */
  const deleted = (from: number, to: number, hideOwnDaylog = true, userEvent = "delete.backward") => {
    const ctx = { docDate: "2026-10-03", hideOwnDaylog, openRef: () => {}, peekRef: () => {} };
    let state = EditorState.create({ doc, selection: { anchor: to }, extensions: [markdown({ base: markdownLanguage }), contextField.init(() => ctx), focusedField, daylogField, keepHiddenDaylog] });
    state = state.update({ effects: setFocused.of(true) }).state;
    return state.update({ changes: { from, to }, userEvent }).state.doc.toString();
  };
  const line = doc.indexOf("Rain");

  it("keeps the line under a left-out block off its closing fence", () => expect(deleted(line - 1, line)).toBe(doc));
  it("keeps it off when the browser deletes further back by itself, as typing", () => expect(deleted(line - 12, line, true, "input.type")).toBe(doc));
  it("deletes within that line as ever", () => expect(deleted(line, line + 1)).toBe("```daylog\n```\nain"));
  it("deletes in the block once its source shows", () => expect(deleted(line - 2, line - 1)).toBe("```daylog\n``\nRain"));
  it("changes nothing under a block that is drawn", () => expect(deleted(line - 1, line, false)).toBe("```daylog\n```Rain"));
});
