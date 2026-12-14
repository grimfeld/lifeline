import { describe, expect, it } from "vitest";
import { todayBoard } from "./today";
import { practiceQueue } from "./practice";
import { itemMaterial } from "./prompts";
import { RECALL, TOPIC, WORD, type Grade, type Material, type Recall, type Topic, type Word } from "./types";

/** Local wall-clock instants, so day boundaries are the test machine's own. */
const at = (day: number, h = 9, m = 0) => new Date(2026, 8, day, h, m).toISOString();
const NOW = new Date(at(10, 12));

const topic = (id: string, newCap = 10, archived = false): Topic => ({ id, type: TOPIC, title: id, tags: [], folder: "", createdAt: "", updatedAt: "", deleted: 0, name: id, newCap, archived }) as Topic;

const word = (id: string, topicId: string, paused = false): Material =>
  itemMaterial({ id, type: WORD, title: id, tags: [], folder: "", createdAt: "", updatedAt: "", deleted: 0, languageId: topicId, term: id, meaning: "", notes: "", origin: "", originId: "", paused, addedAt: at(1) } as Word);

let n = 0;
const recall = (topicId: string, itemId: string, slot: string, grade: Grade, when: string): Recall =>
  ({ id: `r${n++}`, type: RECALL, title: "", tags: [], folder: "", createdAt: "", updatedAt: "", deleted: 0, languageId: topicId, itemId, slot, grade, at: when }) as Recall;

/** Both Prompts of a Word passed on `day`: due again a few days on. */
const practised = (topicId: string, itemId: string, day: number) => [recall(topicId, itemId, "forward", "pass", at(day)), recall(topicId, itemId, "reverse", "pass", at(day))];

describe("todayBoard", () => {
  it("counts each active Topic's new Prompts up to its own cap, and sums them on the strip", () => {
    const board = todayBoard([topic("bio", 1), topic("es", 3)], [word("a", "es"), word("b", "es"), word("c", "bio")], [], NOW);
    expect(board.tiles.map((t) => [t.topic.id, t.due, t.fresh, t.newWaiting])).toEqual([
      ["bio", 0, 1, 2],
      ["es", 0, 3, 4],
    ]);
    expect(board.due).toBe(0);
    expect(board.fresh).toBe(4);
    expect(board.ready).toBe(4);
  });

  it("leaves out archived Topics and paused material", () => {
    const board = todayBoard([topic("es"), topic("old", 10, true)], [word("a", "es", true), word("b", "old")], [], NOW);
    expect(board.tiles.map((t) => [t.topic.id, t.live])).toEqual([["es", 0]]);
    expect(board.ready).toBe(0);
  });

  it("counts what fell due, and names the Topics with something ready, in order", () => {
    const board = todayBoard([topic("bio", 0), topic("es", 0), topic("hist", 0)], [word("a", "es"), word("c", "hist"), word("d", "bio")], [...practised("es", "a", 2), ...practised("bio", "d", 9)], NOW);
    expect(board.tiles.map((t) => t.due)).toEqual([0, 2, 0]);
    expect(board.due).toBe(2);
    expect(board.readyTopics).toEqual(["es"]);
  });

  it("gives each tile its week ahead and next due day, and the strip the soonest and every new waiting", () => {
    const board = todayBoard([topic("bio", 0), topic("es", 0)], [word("d", "bio"), word("e", "bio")], practised("bio", "d", 9), NOW);
    const bio = board.tiles[0]!;
    expect(bio.week.map((d) => d.count)).toEqual([0, 2, 0, 0, 0, 0, 0]);
    expect(bio.week[0]!.day).toBe("2026-09-10");
    expect(bio.nextDay).toBe("2026-09-11");
    expect(board.tiles[1]!.nextDay).toBeNull();
    expect(board.ready).toBe(0);
    expect(board.nextDay).toBe("2026-09-11");
    expect(board.newWaiting).toBe(2);
  });

  it("reads each Topic's Retention from its own Recalls, null with none to read", () => {
    const recalls = [recall("fr", "f", "forward", "pass", at(1)), recall("fr", "f", "forward", "fail", at(5)), recall("fr", "f", "forward", "pass", at(6))];
    const board = todayBoard([topic("es"), topic("fr")], [word("a", "es"), word("f", "fr")], recalls, NOW);
    expect(board.tiles[0]!.retention).toBeNull();
    expect(board.tiles[1]!.retention).toBe(0.5);
  });

  it("reads the same number the practice of everything draws", () => {
    const topics = [topic("bio", 1), topic("es", 2)];
    const material = [word("a", "es"), word("b", "es"), word("c", "bio"), word("d", "bio")];
    const recalls = [...practised("es", "a", 2), recall("bio", "c", "forward", "pass", at(10, 8))];
    const everything = practiceQueue(material, recalls, { now: NOW, newCap: (t) => topics.find((x) => x.id === t)!.newCap });
    const board = todayBoard(topics, material, recalls, NOW);
    expect([board.due, board.fresh]).toEqual([everything.due, everything.newToday]);
    expect(board.tiles.map((t) => t.fresh)).toEqual([0, 2]);
  });
});
