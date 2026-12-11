import { describe, expect, it } from "vitest";
import { activeOf, sortedTopics } from "./topics";
import { TOPIC, type Topic } from "./types";

const topic = (id: string, name: string, archived = false): Topic => ({ id, type: TOPIC, title: name, tags: [], folder: "", createdAt: "", updatedAt: "", deleted: 0, name, newCap: 10, archived }) as Topic;

describe("sortedTopics", () => {
  it("orders the Topics by name", () => {
    expect(sortedTopics([topic("b", "Spanish"), topic("a", "History"), topic("c", "Philosophy")]).map((t) => t.name)).toEqual(["History", "Philosophy", "Spanish"]);
  });
});

describe("activeOf: the active Topic", () => {
  const topics = sortedTopics([topic("es", "Spanish"), topic("hi", "History", true), topic("ph", "Philosophy")]);

  it("is the one remembered on this device", () => {
    expect(activeOf(topics, "es")?.id).toBe("es");
  });

  it("is the first unarchived one when none is remembered, or the remembered one is archived or gone", () => {
    expect(activeOf(topics, "")?.id).toBe("ph");
    expect(activeOf(topics, "hi")?.id).toBe("ph");
    expect(activeOf(topics, "gone")?.id).toBe("ph");
  });

  it("is none when every Topic is archived", () => {
    expect(activeOf([topic("hi", "History", true)], "hi")).toBeUndefined();
  });
});
