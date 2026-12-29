import { describe, expect, it, vi } from "vitest";
import { splitFrontmatter } from "../markdown";
import { searchDocuments, searchPages, tagSnippet } from "./search";
import type { Document, DocumentTypeDef } from "./types";

// A pass-through spy: how many times search.ts strips a body down to its words.
vi.mock("../markdown", async (load) => {
  const real = await load<typeof import("../markdown")>();
  return { ...real, splitFrontmatter: vi.fn(real.splitFrontmatter) };
});
const strips = () => vi.mocked(splitFrontmatter).mock.calls.length;

const note = (id: string, title: string, body: string, updatedAt = "2026-01-01"): Document => ({ id, title, body, type: "note", folder: "", tags: [], createdAt: "2026-01-01", updatedAt, deleted: 0 });

describe("tagSnippet", () => {
  it("centers on the first #tag occurrence", () => {
    const body = "x".repeat(200) + " here is #idea worth keeping " + "y".repeat(200);
    const s = tagSnippet(body, "idea", 20);
    expect(s).toContain("#idea");
    expect(s.startsWith("…")).toBe(true);
    expect(s.endsWith("…")).toBe(true);
    expect(s.length).toBeLessThan(60);
  });
  it("does not match a longer tag or a heading", () => {
    expect(tagSnippet("# idea\nsome #ideas text", "idea")).not.toContain("#ideas…");
    expect(tagSnippet("just prose", "idea")).toBe("just prose");
  });
});

describe("searchDocuments", () => {
  const notes = [note("a", "Alpha", "nothing here", "2026-01-02"), note("b", "Beta", "the alpha particle", "2026-01-03"), note("c", "Gamma", "zzz")];
  it("ranks title, then alias, then body", () => {
    expect(searchDocuments(notes, "ALPHA", (n) => (n.id === "c" ? ["alphabet"] : [])).map((h) => h.doc.id)).toEqual(["a", "c", "b"]);
  });
  it("snippets around a body match and returns nothing for an empty query", () => {
    expect(searchDocuments(notes, "particle")[0]?.snippet).toContain("alpha particle");
    expect(searchDocuments(notes, "  ")).toEqual([]);
  });
  it("strips each Document's body once: a second search over the same Documents strips none again", () => {
    const fresh = Array.from({ length: 5 }, (_, i) => note(`s${i}`, `Note ${i}`, `**bold** words number ${i} about tides`));
    searchDocuments(fresh, "tides");
    const before = strips();
    expect(searchDocuments(fresh, "number").map((h) => h.doc.id)).toHaveLength(5);
    expect(searchDocuments(fresh, "tides")[0]?.snippet).toContain("bold words number");
    expect(strips()).toBe(before);
  });
  it("keeps at most `limit` hits, the best ranked, and builds the words around a match only for those", () => {
    const fresh = Array.from({ length: 5 }, (_, i) => note(`l${i}`, `Harbour ${i}`, `body ${i}`, `2026-02-0${i + 1}`));
    const before = strips();
    expect(searchDocuments(fresh, "harbour", () => [], 2).map((h) => h.doc.id)).toEqual(["l4", "l3"]);
    expect(strips() - before).toBeLessThanOrEqual(2);
  });
});

describe("searchDocuments: letters written another way", () => {
  const ids = (docs: Document[], q: string) => searchDocuments(docs, q).map((h) => h.doc.id);
  it("matches whatever the accents and capitals, on either side, in titles and bodies", () => {
    const docs = [note("body", "2019-07-14", "Une journée d'ÉTÉ à la plage"), note("title", "Été indien", "")];
    expect(ids(docs, "ete").sort()).toEqual(["body", "title"]);
    expect(ids(docs, "été").sort()).toEqual(["body", "title"]);
    expect(ids([note("plain", "Menu", "un cafe noir")], "café")).toEqual(["plain"]);
  });
  it("matches an accent stored as its own character, and keeps the words around the match in place", () => {
    const [hit] = searchDocuments([note("a", "Menu", `${"cafe\u0301 ".repeat(40)}lighthouse${" İstanbul".repeat(40)}`)], "lighthouse");
    expect(hit?.snippet).toContain("café lighthouse İstanbul");
  });
  it("matches a curly apostrophe, as a phone types it, with a straight one, and back", () => {
    expect(ids([note("a", "Menu", "l’école est finie")], "l'école")).toEqual(["a"]);
    expect(ids([note("a", "Menu", "I don't know")], "don’t know")).toEqual(["a"]);
  });
  it("reads any run of spaces in the query as one", () => {
    expect(ids([note("a", "Menu", "the letter\nabout Marie")], "letter  about")).toEqual(["a"]);
  });
  it("finds a word typed with the marks a body's words are read without", () => {
    expect(ids([note("a", "Menu", "see my_file here")], "my_file")).toEqual(["a"]);
    expect(ids([note("a", "Menu", "nothing here")], "***")).toEqual([]);
  });
  it("puts the page titled exactly so first, so the limit never drops it", () => {
    const docs = [note("exact", "Harbour", "", "2020-01-01"), note("newer", "Harbour lights", "", "2026-01-01"), note("newest", "Old harbour", "", "2026-02-01")];
    expect(searchDocuments(docs, "harbour", () => [], 1).map((h) => h.doc.id)).toEqual(["exact"]);
  });
});

describe("searchPages (the palette's search)", () => {
  const types: Record<string, Partial<DocumentTypeDef>> = {
    daily: { body: "required" },
    note: { body: "required" },
    template: { body: "required" },
    version: { body: "required", internal: true },
    task: { body: "optional" },
    contact: { body: "none" },
  };
  const typeOf = (id: string) => (types[id] ? ({ id, label: id, titleRule: "name", fields: [], builtIn: true, body: "optional", ...types[id] } as DocumentTypeDef) : undefined);
  const page = (id: string, type: string, folder: string, title: string, body: string): Document => ({ id, title, body, type, folder, tags: [], createdAt: "2026-01-01", updatedAt: "2026-01-01", deleted: 0 });
  const pages = [
    page("day", "daily", "Journal/2026/03", "2026-03-14", "Walked to the lighthouse at dawn."),
    page("secret", "note", "Private", "Diary", "The lighthouse keeper's letter."),
    page("deep", "note", "Private/Old", "Older", "Another lighthouse."),
    page("tpl", "template", "Templates", "Day", "lighthouse prompt"),
    page("ver", "version", "", "Essay v1", "lighthouse draft"),
    page("task", "task", "", "Paint the lighthouse", ""),
    page("taskbody", "task", "", "Call", "about the lighthouse"),
    page("keeper", "contact", "", "Ana", "keeps the lighthouse"),
  ];
  const locked = { configured: true, locked: true };
  const open = { configured: true, locked: false };

  it("never lists a page behind the Private lock while it is locked", () => {
    const ids = searchPages(pages, "lighthouse", { gate: locked, typeOf }).map((h) => h.doc.id);
    expect(ids).toContain("day");
    expect(ids).not.toContain("secret");
    expect(ids).not.toContain("deep");
  });

  it("lists Private pages once the lock is open", () => {
    expect(searchPages(pages, "lighthouse", { gate: open, typeOf }).map((h) => h.doc.id)).toEqual(expect.arrayContaining(["secret", "deep"]));
  });

  it("starts at three letters", () => {
    expect(searchPages(pages, "li", { gate: open, typeOf })).toEqual([]);
    expect(searchPages(pages, " li ", { gate: open, typeOf })).toEqual([]);
    expect(searchPages(pages, "lig", { gate: open, typeOf }).length).toBeGreaterThan(0);
  });

  it("lists pages, not templates, internal Documents or a field-only record without words", () => {
    const ids = searchPages(pages, "lighthouse", { gate: open, typeOf }).map((h) => h.doc.id);
    expect(ids).not.toContain("tpl");
    expect(ids).not.toContain("ver");
    expect(ids).not.toContain("task");
    expect(ids).toContain("taskbody");
  });

  it("lists what the Vault lists: never a Document whose type takes no body, even with text in it", () => {
    expect(searchPages(pages, "lighthouse", { gate: open, typeOf }).map((h) => h.doc.id)).not.toContain("keeper");
  });

  it("keeps at most `limit` pages", () => {
    expect(searchPages(pages, "lighthouse", { gate: open, typeOf, limit: 2 })).toHaveLength(2);
  });

  it("gives the words around the match", () => {
    expect(searchPages(pages, "dawn", { gate: locked, typeOf })[0]?.snippet).toContain("lighthouse at dawn");
  });
});
