import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { initApps } from "../registry";
import { documentsTable, getDocument, patchDocument, rewriteBody } from "./store";
import { createDocument } from "./ops";
import { lockPrivate, PRIVATE_FOLDER, setPrivatePassword } from "../private";
import type { DocumentTypeDef } from "./types";

const note: DocumentTypeDef = { id: "note", label: "Notes", singular: "Note", titleRule: "name", body: "optional", fields: [], builtIn: true, vault: true };
initApps([{ id: "t", title: "T", types: [note], screens: [], cards: [], commands: [] }]);

beforeEach(async () => {
  await documentsTable().clear();
});

describe("patchDocument", () => {
  it("keeps both of two patches to one Document sent at once: neither writes back the other's old value", async () => {
    const doc = await createDocument({ type: "note", title: "Anne Dupont", folder: "" });
    await Promise.all([patchDocument(doc.id, { aliases: ["Mum"] }), patchDocument(doc.id, { relationship: "my mother" }), patchDocument(doc.id, { tags: ["family"] })]);
    expect(await getDocument(doc.id)).toMatchObject({ aliases: ["Mum"], relationship: "my mother", tags: ["family"] });
  });

  it("a failing patch does not stop the next", async () => {
    const doc = await createDocument({ type: "note", title: "A", folder: "" });
    await Promise.all([patchDocument("nope", { x: 1 }), patchDocument(doc.id, { relationship: "x" })]);
    expect((await getDocument(doc.id))?.relationship).toBe("x");
  });
});

describe("rewriteBody", () => {
  it("writes over the text it was worked out from, and leaves any other alone and says so", async () => {
    const doc = await createDocument({ type: "note", title: "B", folder: "", body: "one" });
    expect(await rewriteBody(doc.id, "one", "two")).toBe(true);
    expect((await getDocument(doc.id))?.body).toBe("two");
    // An edit queued first is kept.
    const edit = patchDocument(doc.id, { body: "two, and more" });
    expect(await rewriteBody(doc.id, "two", "three")).toBe(false);
    await edit;
    expect((await getDocument(doc.id))?.body).toBe("two, and more");
  });

  it("leaves a Document in Private alone once Private has locked, and says so (ADR 0038)", async () => {
    await setPrivatePassword("secret");
    const doc = await createDocument({ type: "note", title: "Diary", folder: PRIVATE_FOLDER, body: "one" });
    lockPrivate();
    expect(await rewriteBody(doc.id, "one", "two")).toBe(false);
    expect((await documentsTable().get(doc.id))?.body).toBe("one");
  });
});
