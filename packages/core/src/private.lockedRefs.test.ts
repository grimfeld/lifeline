import "fake-indexeddb/auto";
import { beforeAll, beforeEach, expect, it } from "vitest";
import { buildLinkIndex } from "./documents/links";
import { allDocumentTypes, saveDocumentType } from "./documents/registry";
import { allDocuments, documentsTable, putDocument } from "./documents/store";
import type { DocumentTypeDef } from "./documents/types";
import { lockPrivate, privateLockedRefs, setPrivatePassword } from "./private";
import { initApps } from "./registry";

const base: Omit<DocumentTypeDef, "id" | "label"> = { titleRule: "name", body: "optional", builtIn: true, vault: true, fields: [], linkable: true };
const types: DocumentTypeDef[] = [
  { ...base, id: "note", label: "Notes" },
  // One whose aliases are in a Field of another name, and which derives one more.
  { ...base, id: "friend", label: "Friends", linkable: { aliasesField: "nicknames", extraNames: (d) => [String(d.givenName ?? "")] } },
];

beforeAll(() => initApps([{ id: "t", title: "T", types, screens: [], cards: [], commands: [] }]));
beforeEach(async () => {
  await documentsTable().clear();
  await setPrivatePassword("secret");
});

/** What each name links to, as the pages see it. */
async function linksTo(...names: string[]) {
  const index = buildLinkIndex(await allDocuments(), allDocumentTypes(), await privateLockedRefs());
  return names.map((n) => index.resolve(n).kind);
}

it("a link by another name of a Document in Private shows a lock, as one by its title does (ADR 0038)", async () => {
  await putDocument({ type: "note", title: "Diary", folder: "Private", aliases: ["Carnet intime"] });
  await putDocument({ type: "friend", title: "Alexandra", folder: "Private/People", nicknames: ["Sacha"], givenName: "Alix" });
  expect(await linksTo("Diary", "carnet INTIME", "note:Carnet intime", "Sacha", "Alix")).toEqual(["doc", "doc", "doc", "doc", "doc"]);
  await lockPrivate();
  expect(await linksTo("Diary", "carnet INTIME", "note:Carnet intime", "Sacha", "Alix")).toEqual(["locked", "locked", "locked", "locked", "locked"]);
  expect(await linksTo("Carnet", "")).toEqual(["unresolved", "unresolved"]);
});

it("a type of the user's own keeps its aliases in its Aliases Field", async () => {
  await saveDocumentType({ typeId: "recipe", label: "Recipes", icon: "", folder: "", body: "optional", linkable: true, fields: [{ key: "aliases", label: "Aliases", kind: "list" }], order: 0 });
  await putDocument({ type: "recipe", title: "Soup", folder: "Private", aliases: ["Broth"] });
  await lockPrivate();
  expect(await linksTo("Broth")).toEqual(["locked"]);
});

it("a Document outside Private that has the name is still the one linked", async () => {
  await putDocument({ type: "note", title: "Diary", folder: "Private", aliases: ["Log"] });
  await putDocument({ type: "note", title: "Log", folder: "" });
  await lockPrivate();
  expect(await linksTo("Log")).toEqual(["doc"]);
});
