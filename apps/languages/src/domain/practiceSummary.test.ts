import { describe, expect, it } from "vitest";
import { itemMaterial } from "./prompts";
import { practiceSummary } from "./practiceSummary";
import type { PracticeResult } from "./practiceProgress";
import { RECALL, WORD, type Grade, type Material, type Recall, type Word } from "./types";

const at = (day: number, h = 9, m = 0) => new Date(2026, 8, day, h, m).toISOString();
const NOW = new Date(2026, 8, 10, 12);
const word = (id: string, topic = "it"): Material =>
  itemMaterial({ id, type: WORD, title: id, tags: [], folder: "", createdAt: "", updatedAt: "", deleted: 0, languageId: topic, term: id, meaning: "", notes: "", origin: "", originId: "", paused: false, addedAt: at(1) } as Word);
let n = 0;
const recall = (itemId: string, grade: Grade, when: string, topic = "it", slot = "forward"): Recall =>
  ({ id: `r${n++}`, type: RECALL, title: "", tags: [], folder: "", createdAt: "", updatedAt: "", deleted: 0, languageId: topic, itemId, slot, grade, at: when }) as Recall;
const result = (itemId: string, topicId: string, grade: Grade, slot = "forward"): PracticeResult => ({ key: `${itemId}|${slot}`, itemId, topicId, grade, recallId: `x${n++}` });

describe("practiceSummary", () => {
  it("reads nothing at all as nothing practised", () => {
    expect(practiceSummary({ results: [], items: [], recalls: [], now: NOW })).toEqual({ passed: 0, failed: 0, topics: [], leeches: [], nextDue: null });
  });

  it("counts passes and fails in total and per Topic, in the order the Topics were first practised", () => {
    const results = [result("a", "it", "pass"), result("b", "bio", "fail"), result("a", "it", "pass", "reverse"), result("c", "it", "fail")];
    const s = practiceSummary({ results, items: [], recalls: [], now: NOW });
    expect([s.passed, s.failed]).toEqual([2, 2]);
    expect(s.topics).toEqual([
      { topicId: "it", passed: 2, failed: 1 },
      { topicId: "bio", passed: 0, failed: 1 },
    ]);
  });

  it("handles one Topic and zero fails", () => {
    const s = practiceSummary({ results: [result("a", "it", "pass"), result("b", "it", "pass")], items: [], recalls: [], now: NOW });
    expect(s).toMatchObject({ passed: 2, failed: 0, topics: [{ topicId: "it", passed: 2, failed: 0 }] });
  });

  it("handles all fails", () => {
    const s = practiceSummary({ results: [result("a", "it", "fail"), result("a", "it", "fail")], items: [], recalls: [], now: NOW });
    expect(s).toMatchObject({ passed: 0, failed: 2, topics: [{ topicId: "it", passed: 0, failed: 2 }] });
  });

  it("names the Leeches met in this practice, not other Leeches of the Topic", () => {
    const fails = (id: string) => [1, 2, 3, 4].map((d) => recall(id, "fail", at(d)));
    const s = practiceSummary({ results: [result("a", "it", "fail")], items: [word("a"), word("b")], recalls: [...fails("a"), ...fails("b")], now: NOW });
    expect(s.leeches).toEqual([{ itemId: "a", slot: "forward", fails: 4 }]);
  });

  it("gives no next due when nothing is scheduled ahead", () => {
    const s = practiceSummary({ results: [result("a", "it", "fail")], items: [word("a")], recalls: [], now: NOW });
    expect(s.nextDue).toBeNull();
  });

  it("gives the soonest due and how many Prompts fall due that same day", () => {
    const items = [word("a"), word("b")];
    // Passed minutes ago: each is next due on a later day; both fall on the one day.
    const recalls = [recall("a", "pass", at(10, 11, 55)), recall("a", "pass", at(10, 11, 56), "it", "reverse"), recall("b", "pass", at(10, 11, 57))];
    const s = practiceSummary({ results: [result("a", "it", "pass")], items, recalls, now: NOW });
    expect(s.nextDue?.count).toBe(3);
    expect(s.nextDue!.at.getTime()).toBeGreaterThan(NOW.getTime());
  });
});
