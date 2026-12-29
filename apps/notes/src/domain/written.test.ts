import { describe, expect, it } from "vitest";
import { isWrittenDay, ownWords, writtenDates, wordCount } from "./written";
import { DAILY_TEMPLATE } from "./types";

const day = (title: string, body: string) => ({ type: "daily", title, body });

describe("isWrittenDay", () => {
  it("a Day holding only its Template is not written", () => {
    expect(isWrittenDay(day("2026-10-20", DAILY_TEMPLATE))).toBe(false);
  });

  it("a Day holding only its daylog block is not written", () => {
    expect(isWrittenDay(day("2026-10-20", "```daylog\n```\n"))).toBe(false);
  });

  it("one line of the user's own makes it written", () => {
    expect(isWrittenDay(day("2026-10-20", `${DAILY_TEMPLATE}Rain.`))).toBe(true);
    expect(isWrittenDay(day("2026-10-20", DAILY_TEMPLATE.replace("### Citation du jour\n", "### Citation du jour\nok\n")))).toBe(true);
  });

  it("no Day is not written", () => {
    expect(isWrittenDay(undefined)).toBe(false);
  });

  it("frontmatter, empty list items and empty quotes are not words", () => {
    expect(isWrittenDay(day("2026-10-20", "---\nmood: 3\n---\n### Today\n\n- \n1. \n- [ ] \n>\n"))).toBe(false);
  });
});

describe("ownWords", () => {
  it("keeps what the user typed, one space between lines", () => {
    expect(ownWords(`${DAILY_TEMPLATE}First line\n\nSecond line`)).toBe("First line Second line");
  });
});

describe("writtenDates", () => {
  it("the dates of the written Days only, never another type's", () => {
    const dates = writtenDates([
      day("2026-10-20", DAILY_TEMPLATE),
      day("2026-10-19", `${DAILY_TEMPLATE}Words.`),
      { type: "thought", title: "2026-10-18", body: "words of a Thought" },
    ]);
    expect([...dates]).toEqual(["2026-10-19"]);
  });
});

describe("a rule is not frontmatter", () => {
  it("words between two rules at the top still count", () => {
    expect(isWrittenDay(day("2026-10-20", "---\nI wrote this.\n---\n"))).toBe(true);
  });
});

describe("wordCount", () => {
  it("counts nothing for a Day holding only its Template", () => {
    expect(wordCount(DAILY_TEMPLATE)).toBe(0);
    expect(wordCount("")).toBe(0);
  });

  it("counts the words typed under the Template's headings, not the headings", () => {
    expect(wordCount(`## A long title\n\n${DAILY_TEMPLATE}Rain all day.\n\nThen sun`)).toBe(5);
  });

  it("leaves out the daylog block, however it is fenced or filled", () => {
    expect(wordCount("```daylog\napps: tasks\n```\n\none two")).toBe(2);
    expect(wordCount("~~~daylog\ndate: 2026-01-01\n~~~\none")).toBe(1);
  });

  it("does not count list, task, quote or number markers, lone punctuation or embeds", () => {
    expect(wordCount("- one\n* [x] two\n1. three\n> four — five !\n![[photo.jpg]] ![a cat](cat.png)")).toBe(5);
  });

  it("counts a link as the words it shows", () => {
    expect(wordCount("[the site](https://example.com/a b) [[Ada Lovelace]] [[Ada Lovelace|Ada]]")).toBe(5);
  });
});

describe("wordCount on a line of unclosed brackets", () => {
  it.each(["![[", "![", "![](", "[", "[[", "[](", "[[a|"])("scans repeated %s in linear time", (opener) => {
    const line = opener.repeat(50_000);
    const start = performance.now();
    wordCount(line);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("reads an unclosed opener as it did: up to the first closer", () => {
    expect(wordCount("![[one ![[photo.jpg]] two")).toBe(1);
    expect(wordCount("![[one](cat.png) two")).toBe(1);
    expect(wordCount("[one](two [three]")).toBe(2);
    expect(wordCount("![a ![[photo.jpg]] two")).toBe(2);
    expect(wordCount("![]( one ![[photo.jpg]]")).toBe(1);
    expect(wordCount("![two ![[photo.jpg]] words](u)")).toBe(2);
  });
});
