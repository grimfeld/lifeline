import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { initApps } from "../registry";
import { allDocuments, documentsTable, getDocument, putDocument } from "./store";
import { defaultTemplateFor, makeDefaultTemplate, templateFor } from "./ops";
import type { DocumentTypeDef } from "./types";

const day: DocumentTypeDef = { id: "day", label: "Days", titleRule: "name", body: "optional", fields: [], builtIn: true };
const template: DocumentTypeDef = { id: "template", label: "Templates", titleRule: "name", body: "required", fields: [], folder: "Templates", builtIn: true };
initApps([{ id: "t", title: "T", types: [day, template], screens: [], cards: [], commands: [] }]);

beforeEach(async () => {
  await documentsTable().clear();
});

const tpl = (id: string, title: string, body: string, forType: string | undefined = "day") =>
  putDocument({ id, type: "template", title, folder: "Templates", body, ...(forType ? { forType } : {}) });

describe("makeDefaultTemplate (CONTEXT.md \"Template\", ADR 0146)", () => {
  it("swaps titles: the chosen one takes the type's id, the old default keeps its body under a name of its own", async () => {
    await tpl("old", "day", "old body");
    await tpl("new", "Gratitude day", "new body");
    await makeDefaultTemplate("day", "new");
    expect(await getDocument("new")).toMatchObject({ title: "day", body: "new body", forType: "day" });
    expect(await getDocument("old")).toMatchObject({ title: "Day (previous default)", body: "old body", forType: "day" });
    expect(defaultTemplateFor("day", await allDocuments())?.id).toBe("new");
    expect(await templateFor("day", "2026-12-29")).toBe("new body");
  });

  it("names an old default that had no name beyond the type's id, and keeps it the type's, even from before forType", async () => {
    await tpl("old", "day", "old body", undefined);
    await tpl("taken", "Day (previous default)", "x");
    await tpl("new", "Short day", "new body");
    await makeDefaultTemplate("day", "new");
    expect(await getDocument("old")).toMatchObject({ title: "Day (previous default 2)", body: "old body", forType: "day" });
    expect(await getDocument("taken")).toMatchObject({ title: "Day (previous default)" });
  });

  it("trades back and forth without the names counting up: the name the chosen one leaves is free", async () => {
    await tpl("a", "day", "a");
    await tpl("b", "Gratitude day", "b");
    await makeDefaultTemplate("day", "b");
    await makeDefaultTemplate("day", "a");
    expect(await getDocument("a")).toMatchObject({ title: "day", body: "a" });
    expect(await getDocument("b")).toMatchObject({ title: "Day (previous default)", body: "b" });
  });

  it("makes one the default when the type had none, renaming nothing else", async () => {
    await tpl("a", "Long day", "a");
    await tpl("b", "Short day", "b");
    await makeDefaultTemplate("day", "b");
    expect(await getDocument("b")).toMatchObject({ title: "day" });
    expect(await getDocument("a")).toMatchObject({ title: "Long day" });
  });

  it("writes both or neither: a failed save leaves both Templates as they were", async () => {
    await tpl("old", "day", "old body");
    await tpl("new", "Gratitude day", "new body");
    const refuse = (_mods: unknown, _key: unknown, obj: { id: string }) => {
      if (obj.id === "old") throw new Error("disk full");
    };
    documentsTable().hook("updating", refuse);
    try {
      await expect(makeDefaultTemplate("day", "new")).rejects.toThrow();
    } finally {
      documentsTable().hook("updating").unsubscribe(refuse);
    }
    expect(await getDocument("new")).toMatchObject({ title: "Gratitude day" });
    expect(await getDocument("old")).toMatchObject({ title: "day" });
  });

  it("keeps a body edited after the Templates were read: only the title and forType are written", async () => {
    await tpl("old", "day", "old body");
    await tpl("new", "Gratitude day", "new body");
    const made = makeDefaultTemplate("day", "new");
    // Queued behind the read, ahead of the write: what a sync landing in between does.
    await Promise.all([documentsTable().update("old", { body: "old, edited" }), documentsTable().update("new", { body: "new, edited" })]);
    await made;
    expect(await getDocument("old")).toMatchObject({ title: "Day (previous default)", body: "old, edited" });
    expect(await getDocument("new")).toMatchObject({ title: "day", body: "new, edited" });
  });
});
