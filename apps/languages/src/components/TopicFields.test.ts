import { describe, expect, it } from "vitest";
import { capError, followSaved, sameDraft, topicDraft, topicInputOf } from "./TopicFields";
import { TOPIC, type Topic } from "../domain/types";

const spanish = { id: "es", type: TOPIC, title: "Spanish", tags: [], folder: "", createdAt: "", updatedAt: "", deleted: 0, name: "Spanish", newCap: 7, archived: false, enyeOwn: true, tallies: [{ target: "habits/h1", value: "one", occurrence: "day" }] } as unknown as Topic;

describe("a Topic's draft", () => {
  it("starts a new Topic at the default cap, with nothing else set", () => {
    expect(topicDraft()).toEqual({ name: "", cap: "10", tallies: [], enyeOwn: false });
  });

  it("goes back to the Topic's own settings unchanged", () => {
    expect(topicInputOf(topicDraft(spanish))).toEqual({ name: "Spanish", newCap: 7, tallies: [{ target: "habits/h1", value: "one", occurrence: "day" }], enyeOwn: true });
  });
});

describe("the daily new cap", () => {
  it("takes a whole number, 0 or more", () => {
    expect(capError("0")).toBeUndefined();
    expect(capError(" 12 ")).toBeUndefined();
    expect(topicInputOf({ ...topicDraft(), cap: " 12 " })).toMatchObject({ newCap: 12 });
  });

  it("refuses a negative, fractional, empty or non-number cap, and the draft is no Topic's input then", () => {
    for (const cap of ["-1", "2.5", "", "  ", "ten"]) {
      expect(capError(cap)).toBe("A whole number, 0 or more");
      expect(topicInputOf({ ...topicDraft(), cap })).toEqual({ error: "A whole number, 0 or more" });
    }
  });
});

describe("sameDraft", () => {
  it("is true for the same settings, whatever order a Tally's keys were written in", () => {
    const a = topicDraft(spanish);
    const b = { ...a, tallies: [{ occurrence: "day", value: "one", target: "habits/h1" }] };
    expect(sameDraft(a, b)).toBe(true);
  });

  it("is false once a field differs", () => {
    const a = topicDraft(spanish);
    expect(sameDraft(a, { ...a, name: "Español" })).toBe(false);
    expect(sameDraft(a, { ...a, cap: "8" })).toBe(false);
    expect(sameDraft(a, { ...a, enyeOwn: false })).toBe(false);
    expect(sameDraft(a, { ...a, tallies: [] })).toBe(false);
    expect(sameDraft(a, { ...a, tallies: [{ target: "habits/h1", value: "two", occurrence: "day" }] })).toBe(false);
  });
});

describe("followSaved: a Settings draft as the saved Topic changes", () => {
  const before = topicDraft(spanish);
  const after = { ...before, name: "Español" };

  it("follows a change saved elsewhere while it holds no edits", () => {
    expect(followSaved({ draft: before, base: before }, after)).toEqual({ draft: after, base: after });
  });

  it("keeps its own edits, now against the new saved settings", () => {
    const edited = { ...before, cap: "3" };
    expect(followSaved({ draft: edited, base: before }, after)).toEqual({ draft: edited, base: after });
  });

  it("stays as it is while nothing saved changed", () => {
    const state = { draft: { ...before, cap: "3" }, base: before };
    expect(followSaved(state, { ...before })).toBe(state);
  });
});
