import { describe, expect, it } from "vitest";
import { meetPrompts, practiceProgress, type PracticeResult } from "./practiceProgress";

const prompt = (key: string, topicId: string) => ({ key, topicId });
const result = (key: string, topicId: string, grade: "pass" | "fail", recallId = `r-${key}-${grade}`): PracticeResult => ({ key, itemId: key.split("|")[0]!, topicId, grade, recallId });

describe("meetPrompts", () => {
  it("adds the Prompts not met yet, keeping the order they were first met in", () => {
    const met = meetPrompts(new Map(), [prompt("a|f", "es"), prompt("b|f", "bio")]);
    expect([...meetPrompts(met, [prompt("c|f", "es"), prompt("a|f", "es")])]).toEqual([
      ["a|f", "es"],
      ["b|f", "bio"],
      ["c|f", "es"],
    ]);
  });

  it("hands back the same map when the queue holds nothing new, so state that holds it does not change", () => {
    const met = meetPrompts(new Map(), [prompt("a|f", "es")]);
    expect(meetPrompts(met, [prompt("a|f", "es")])).toBe(met);
  });
});

describe("practiceProgress", () => {
  const met = new Map([
    ["a|f", "es"],
    ["a|r", "es"],
    ["b|f", "es"],
    ["c|f", "bio"],
    ["d|f", "bio"],
  ]);

  it("before any grade: nothing done of every Prompt met, per Topic in the order they were met", () => {
    expect(practiceProgress(met, [])).toEqual({
      done: 0,
      total: 5,
      passed: 0,
      failed: 0,
      topics: [
        { topicId: "es", done: 0, total: 3 },
        { topicId: "bio", done: 0, total: 2 },
      ],
    });
  });

  it("counts a Prompt done once however often it was graded, and every grade as passed or failed", () => {
    // a|f failed, came back and passed: one Prompt done, one pass and one fail.
    const p = practiceProgress(met, [result("a|f", "es", "fail"), result("c|f", "bio", "pass"), result("a|f", "es", "pass")]);
    expect(p).toMatchObject({ done: 2, total: 5, passed: 2, failed: 1 });
    expect(p.topics).toEqual([
      { topicId: "es", done: 1, total: 3 },
      { topicId: "bio", done: 1, total: 2 },
    ]);
  });

  it("counts a graded Prompt that was never met (it fell due mid-practice) in the total too", () => {
    const p = practiceProgress(met, [result("e|f", "hist", "pass")]);
    expect(p).toMatchObject({ done: 1, total: 6, passed: 1 });
    expect(p.topics.at(-1)).toEqual({ topicId: "hist", done: 1, total: 1 });
  });
});
