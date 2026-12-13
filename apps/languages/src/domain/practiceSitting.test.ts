import { describe, expect, it } from "vitest";
import { observeSitting, sittingStep, sittingView, startSitting, type Sitting } from "./practiceSitting";
import type { PracticeResult } from "./practiceProgress";

const prompt = (key: string, topicId = "es") => ({ key, topicId });
const result = (key: string, recallId: string, grade: "pass" | "fail" = "pass"): PracticeResult => ({ key, itemId: key.split("|")[0]!, topicId: "es", grade, recallId });
const recall = (id: string) => ({ id });

/** A sitting that met a|f and b|f and graded both, each Recall now read back: its queue has run out. */
function ranOut(): Sitting {
  let s = observeSitting(startSitting(), [prompt("a|f"), prompt("b|f")], []);
  s = sittingStep(s, { type: "graded", result: result("a|f", "r1") });
  s = observeSitting(s, [prompt("b|f")], [recall("r1")]);
  s = sittingStep(s, { type: "graded", result: result("b|f", "r2") });
  return observeSitting(s, [], [recall("r1"), recall("r2")]);
}

describe("a Practice's sitting", () => {
  it("meets the Prompts its queue holds and keeps each grade in order", () => {
    let s = observeSitting(startSitting(), [prompt("a|f"), prompt("b|f")], []);
    s = sittingStep(s, { type: "graded", result: result("a|f", "r1", "fail") });
    expect([...s.met.keys()]).toEqual(["a|f", "b|f"]);
    expect(s.results.map((r) => r.recallId)).toEqual(["r1"]);
    expect(sittingView(s, true)).toBe("playing");
  });

  it("hands back the same sitting when nothing it holds changes, so state that holds it settles", () => {
    const s = observeSitting(startSitting(), [prompt("a|f")], []);
    expect(observeSitting(s, [prompt("a|f")], [])).toBe(s);
  });

  it("ends once the queue runs out after a grade, and only once that grade's Recall is read back", () => {
    let s = observeSitting(startSitting(), [prompt("a|f")], []);
    s = sittingStep(s, { type: "graded", result: result("a|f", "r1") });
    // The Recall is written but not read back yet: its Prompt is only held back, the sitting has not ended.
    s = observeSitting(s, [prompt("a|f")], []);
    expect(s.ended).toBe(false);
    expect(sittingView(s, false)).toBe("waiting");
    s = observeSitting(s, [], [recall("r1")]);
    expect(s.ended).toBe(true);
    expect(sittingView(s, false)).toBe("ended");
  });

  it("stays ended when a Prompt falls due while the summary is read, and does not count it", () => {
    const s = observeSitting(ranOut(), [prompt("c|f")], [recall("r1"), recall("r2")]);
    expect(sittingView(s, true)).toBe("ended");
    expect([...s.met.keys()]).toEqual(["a|f", "b|f"]);
  });

  it("Undo after the end reopens the sitting, and holds the end back until the struck Recall is gone", () => {
    let s = sittingStep(ranOut(), { type: "undone", recallId: "r2" });
    expect(s.ended).toBe(false);
    expect(s.results.map((r) => r.recallId)).toEqual(["r1"]);
    // The strike is not read back yet: the queue is still empty, and the sitting waits rather than ending again.
    s = observeSitting(s, [], [recall("r1"), recall("r2")]);
    expect(s.ended).toBe(false);
    expect(sittingView(s, false)).toBe("waiting");
    // Read back: the struck Prompt is due again and plays.
    s = observeSitting(s, [prompt("b|f")], [recall("r1")]);
    expect(sittingView(s, true)).toBe("playing");
    expect(s.met.size).toBe(2);
  });

  it("Practise more starts the sitting over", () => {
    const s = sittingStep(ranOut(), { type: "more" });
    expect(s).toEqual(startSitting());
    expect(sittingView(observeSitting(s, [prompt("c|f")], []), true)).toBe("playing");
  });

  it("with nothing to practise from the start, it shows that rather than waiting", () => {
    expect(sittingView(observeSitting(startSitting(), [], []), false)).toBe("empty");
  });
});
