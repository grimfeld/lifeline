import type { Table } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { ATTACHMENTS, db, DOCUMENTS, type SyncedRecord } from "../data/db";
import { sharedLiveQuery } from "../data/live";
import { reuseUnchanged } from "../data/reconcile";
import { put, putAll, remove, type RecordPatch } from "../data/repo";
import { newId } from "../ids";
import { editQueue } from "../editQueue";
import { todayStr } from "../dates";
import { normalizeTags } from "../tags";
import { extractLinks, extractProseTags, isImageEmbed, normalizeName } from "../markdown";
import { normalizeFolder } from "../folders";
import { allDocumentTypes, documentTypeSync } from "./registry";
import { recallableDefs, registeredApps } from "../registry";
import { inPrivateFolder, privateGate, visibleUnder } from "../private";
import { onWorkspaceChange, useCurrentWorkspaceId, workspaceScope } from "../workspaces";
import { isLinkKind, type Document, type DocumentTypeDef, type FieldDef } from "./types";
import { allRoles, fieldsOfDocument, type RoleDef } from "./roles";
import { assertTitleFree } from "./titles";

/**
 * The Document store (ADR 0018): one Dexie table, one PocketBase collection.
 * Apps read/write their own types through these helpers and never touch
 * another type's semantics (ADR 0019); generic tooling (Bases, Vault, links)
 * reads any type.
 */

export function documentsTable(): Table<Document, string> {
  return db().table(DOCUMENTS) as Table<Document, string>;
}

/**
 * A Document is in scope when its `workspace` matches the current one exactly:
 * "" — shared — inside an unseparated Workspace, the Workspace's own id inside
 * a separated one. A strict partition and never a union, which is the whole of
 * separation (ADR 0048): a separated Workspace does not also see the shared
 * content, which is why turning separation on starts a Workspace empty and
 * content crosses only by being moved.
 */
export function inScope(doc: Pick<Document, "workspace">, scope: string): boolean {
  return (doc.workspace ?? "") === scope;
}

/**
 * The two gates (ADR 0038, ADR 0048): every read below drops the Documents of
 * the Private folder while it is locked, and the Documents of every Workspace
 * but this one. This is the one choke point — no surface checks either gate
 * itself, and nothing reads around them.
 */
export async function gateRows<T extends Document>(rows: T[]): Promise<T[]> {
  const scope = await workspaceScope();
  return visibleUnder(rows, await privateGate()).filter((r) => inScope(r, scope));
}

/** Live rows of one type (tombstones excluded). */
export async function documentsOf<T extends Document = Document>(type: string): Promise<T[]> {
  return gateRows((await documentsTable().where("[type+deleted]").equals([type, 0]).toArray()) as T[]);
}

/** Rows of one type where an indexed field equals a value (`indexes` on the type def). */
export async function documentsWhere<T extends Document = Document>(type: string, field: string, value: unknown): Promise<T[]> {
  const rows = (await documentsTable().where(`[type+${field}]`).equals([type, value as string]).toArray()) as T[];
  return gateRows(rows.filter((r) => !r.deleted));
}

export async function getDocument<T extends Document = Document>(id: string): Promise<T | undefined> {
  const d = (await documentsTable().get(id)) as T | undefined;
  if (!d || d.deleted) return undefined;
  if (inPrivateFolder(d.folder) && (await privateGate()).locked) return undefined;
  if (!inScope(d, await workspaceScope())) return undefined;
  return d;
}

/** Every live Document of every type — for cross-type tooling only (Bases, links, tags). */
export async function allDocuments(): Promise<Document[]> {
  return gateRows(await documentsTable().where("deleted").equals(0).toArray());
}

// The Workspace is a dependency of every read below although no table holds
// it (it lives in memory, per device): a switch must re-run them, or each list
// keeps showing the Workspace it was first read in.

/**
 * Every live Document of every Workspace, still behind the Private gate. Only
 * for whole-Account checks that must never act on one Workspace's view alone —
 * an Attachment some other Workspace's body embeds is not an orphan.
 */
export async function allDocumentsEveryWorkspace(): Promise<Document[]> {
  return visibleUnder(await documentsTable().where("deleted").equals(0).toArray(), await privateGate());
}

/**
 * Every live Document of these types, in every Workspace and past the Private gate.
 * Only for checks that must see what the views hide, such as which Attachments are
 * still held by something (a locked Private Word still holds its clip). Never to display.
 */
export async function documentsOfUngated<T extends Document = Document>(types: string[]): Promise<T[]> {
  const rows = await Promise.all(types.map((t) => documentsTable().where("[type+deleted]").equals([t, 0]).toArray()));
  return rows.flat() as T[];
}

/** React hook: live rows of one type. */
export function useDocuments<T extends Document = Document>(type: string | undefined): T[] {
  const wsId = useCurrentWorkspaceId();
  return useLiveQuery(async () => (type ? await documentsOf<T>(type) : ([] as T[])), [type, wsId], [] as T[]);
}

/** React hook: one Document by id (undefined while loading / when missing). */
export function useDocument<T extends Document = Document>(id: string | undefined): T | undefined {
  const wsId = useCurrentWorkspaceId();
  return useLiveQuery(async () => (id ? await getDocument<T>(id) : undefined), [id, wsId], undefined);
}

let liveRows: Document[] = [];
const allLive = sharedLiveQuery(async () => (liveRows = reuseUnchanged(liveRows, await allDocuments())), [] as Document[], { restartOn: onWorkspaceChange });

/**
 * React hook: every live Document (cross-type tooling). One shared query: every consumer sees the same array per change,
 * and the same object for each Document the change left alone (`reuseUnchanged`), so an autosave re-derives one Document.
 */
export function useAllDocuments(): Document[] {
  return allLive.use();
}

/**
 * React hook: whether `useAllDocuments` holds the store as it is now. False from the first reader's mount, and from a
 * switch of Workspace, until the store has been read: until then it gives nothing. For the link index, `useLinkIndexFresh`.
 */
export function useAllDocumentsFresh(): boolean {
  return allLive.useFresh();
}

/** Effective tags: the explicit list ∪ `#tags` in the body, normalised. */
export function effectiveTags(explicit: readonly string[] | undefined, body: string | undefined): string[] {
  return normalizeTags([...(explicit ?? []), ...(body ? extractProseTags(body) : [])]);
}

/** `Omit` that keeps a Document type's own fields: the built-in one maps over `keyof T`, which the index signature widens to `string`, dropping them. */
type OmitKnown<T, K extends PropertyKey> = { [P in keyof T as P extends K ? never : P]: T[P] };

/** What `putDocument` takes: the type's fields, typed; the common keys it fills itself optional. */
export type DocumentInput<T extends Document = Document> = OmitKnown<T, "id" | "updatedAt" | "deleted" | "tags" | "folder" | "createdAt" | "title"> &
  Partial<Pick<T, "id" | "tags" | "folder" | "createdAt" | "title">>;

/**
 * Write a Document: fills common keys (id, createdAt, folder, derived title),
 * recomputes tags from the body, stamps the LWW clock and queues the push.
 * Returns the stored row.
 *
 * This is also where separation is **written** (ADR 0048): a new Document takes
 * the scope of the Workspace it is made in, so a separated Workspace holds what
 * it creates and an unseparated one shares it. One choke point, as the read has
 * one — every creation path in the app, from a capture Command to a Base's new
 * row, arrives here. An existing row keeps the scope it has, so an edit never
 * moves a Document between Workspaces; only `moveDocumentToWorkspace` does.
 */
export async function putDocument<T extends Document = Document>(input: DocumentInput<T>): Promise<T> {
  const row = await rowOf(input);
  await put<T>(DOCUMENTS, row);
  await runAfterSave(row);
  return row;
}

/** What a patch may never set: a Document's identity and the parts derived when a whole row is written. */
const UNPATCHABLE = ["body", "title", "tags", "type", "workspace", "deleted"] as const;

/** Plain Fields to set on a stored Document, as `patchDocument` sets them: never its body, title, Tags, type, Workspace or tombstone. */
export type DocumentFields = Record<string, unknown> & { [K in (typeof UNPATCHABLE)[number]]?: never };

/**
 * A change to some plain Fields of a stored Document, merged onto the row as
 * it is when the write lands. Given as a function of that row (read in the
 * same write), it can move a Field from where it stands now; null leaves the
 * row alone.
 */
export interface DocumentPatch {
  id: string;
  patch: DocumentFields | ((current: Document) => DocumentFields | null);
}

/** `fields`, refused when it names one of the `UNPATCHABLE` keys (the type says so; this holds for untyped callers too). */
function patchable(fields: DocumentFields | null): DocumentFields | null {
  const bad = fields && UNPATCHABLE.find((k) => k in fields);
  if (bad) throw new Error(`A patch cannot set a Document's ${bad}`);
  return fields;
}

/**
 * Several Documents written as one, as `putDocument` writes each: every one
 * stored, or none (an Event and the blockers attached to it, which must never
 * land half-moved). One LWW clock for all. `patches` change only the plain
 * Fields they name on Documents already stored, each worked out from its row
 * as read inside the same write, so an edit made in the meantime is kept; a
 * Document gone by then is left gone, and a patch naming its body, title,
 * Tags, type, Workspace or tombstone refuses the whole write.
 */
export async function putDocuments(inputs: readonly DocumentInput[], patches: readonly DocumentPatch[] = []): Promise<Document[]> {
  const rows: Document[] = [];
  for (const input of inputs) rows.push(await rowOf(input));
  const checked: RecordPatch<Document>[] = patches.map(({ id, patch }) => ({ id, patch: (current) => patchable(typeof patch === "function" ? patch(current) : patch) }));
  await putAll<Document>(DOCUMENTS, rows, checked);
  for (const row of rows) await runAfterSave(row);
  return rows;
}

/** The row `putDocument` stores for an input: its id, day made, folder, Tags, title and Workspace settled. */
async function rowOf<T extends Document>(input: DocumentInput<T>): Promise<T> {
  const def = documentTypeSync(input.type);
  const id = input.id ?? newId();
  const body = def?.body === "none" ? undefined : (input.body as string | undefined);
  const row = {
    ...input,
    id,
    createdAt: input.createdAt ?? todayStr(),
    folder: normalizeFolder(input.folder ?? ""),
    tags: effectiveTags(input.tags, body),
    title: input.title ?? "",
    workspace: input.workspace ?? (await workspaceScope()),
  } as T;
  if (body === undefined) delete (row as Document).body;
  else (row as Document).body = body;
  if (!row.title && def?.titleOf) row.title = def.titleOf(row);
  if (def?.uniqueTitles) await assertUniqueTitle(row);
  return row;
}

/**
 * A type whose titles are unique in every folder (`uniqueTitles`, a Place's):
 * the one choke point every title passes, from a rename to a page's title
 * field or a Base cell. Checked only when the title is new or changed, so a
 * Document that shares its title from before (a sync, an older build) still saves.
 */
async function assertUniqueTitle(row: Document): Promise<void> {
  const was = await documentsTable().get(row.id);
  if (was && !was.deleted && normalizeName(was.title) === normalizeName(row.title)) return;
  assertTitleFree(await documentsOf(row.type), row.type, row.folder, row.title, row.id);
}

/** The types that keep their own Documents true when one of this type is saved (`afterSaveOf`, ADR 0121), each told in turn. */
async function runAfterSave(saved: Document): Promise<void> {
  for (const def of allDocumentTypes()) {
    const hook = def.afterSaveOf;
    if (!hook?.of.includes(saved.type)) continue;
    try {
      await hook.run(saved);
    } catch (e) {
      console.warn(`[documents] ${def.id} after saving ${saved.type} failed`, e);
    }
  }
}

/** Tombstone a Document (never a hard delete). */
export async function removeDocument(id: string): Promise<void> {
  // The type's cascade first (ADR 0045): whatever exists only in service of
  // this Document goes with it, from every place a Document can be deleted.
  // `removeDocumentsWhere` below tombstones directly, so a cascade that uses
  // it cannot re-enter this.
  const doc = await documentsTable().get(id);
  if (!doc || doc.deleted) return remove(DOCUMENTS, id);
  const def = documentTypeSync(doc.type);
  await def?.onDelete?.(doc);
  await forgetPractice(doc);
  // The links its type asks to undo, and the tombstone, in one write: a failure
  // halfway would leave a live Document already gone from the Fields that held it.
  const holders = def?.unlinkOnDelete ? await unlinkedHolders(doc.id, doc.type) : [];
  const current = (await documentsTable().get(id)) ?? doc;
  await putAll<Document>(DOCUMENTS, [...holders, { ...current, deleted: 1 }]);
}

/** A Recallable Document's practice goes with it, whatever App owns it and whichever keeps the practice (ADR 0073). */
async function forgetPractice(doc: Document): Promise<void> {
  if (!recallableDefs().some((d) => d.typeId === doc.type)) return;
  for (const a of registeredApps()) await a.forgetRecallable?.(doc);
}

/** Whether a Link field may hold a Document of `type`: one restricted to another type may not. A Role-restricted one may. */
function mayHold(f: FieldDef, type: string): boolean {
  if (!isLinkKind(f.kind)) return false;
  if (f.linkRole || !f.linkType) return true;
  return (Array.isArray(f.linkType) ? f.linkType : [f.linkType]).includes(type);
}

/**
 * Where a link to a Document of `type` can be stored: the types whose own
 * Fields may hold it, and the Roles whose Fields may (worn by a Document of
 * any type). Every other Document can't, and is never read.
 */
export function linkHolders(type: string, types: readonly DocumentTypeDef[] = allDocumentTypes(), roles: readonly RoleDef[] = allRoles()): { types: string[]; roles: string[] } {
  return {
    types: types.filter((t) => t.fields.some((f) => mayHold(f, type))).map((t) => t.id),
    roles: roles.filter((r) => r.fields.some((f) => mayHold(f, type))).map((r) => r.id),
  };
}

/**
 * Every live Document, of every Workspace, with `id` taken out of the Link
 * fields that hold it (`unlinkOnDelete`), ready to write: a `links` Field
 * loses the one id; a `link` Field is emptied. Only the Documents that could
 * hold it are read (`linkHolders`, through the type and Role indexes), not the
 * whole store. Each keeps its Workspace, folder and tags (none derives from a
 * Link field); an untitled one is titled again, as `putDocument` would.
 */
async function unlinkedHolders(id: string, type: string): Promise<Document[]> {
  const out: Document[] = [];
  for (const row of await liveHolders(type)) {
    if (row.id === id) continue;
    const patch = unlinked(row, id);
    if (!patch) continue;
    const next = { ...row, ...patch };
    const titleOf = documentTypeSync(row.type)?.titleOf;
    if (!next.title && titleOf) next.title = titleOf(next);
    out.push(next);
  }
  return out;
}

/** The live Documents, of any Workspace, that could hold a link to a Document of `type` (`linkHolders`), each once. */
async function liveHolders(type: string): Promise<Document[]> {
  const holders = linkHolders(type);
  const [byType, byRole] = await Promise.all([
    holders.types.length ? documentsTable().where("[type+deleted]").anyOf(holders.types.map((t) => [t, 0])).toArray() : [],
    holders.roles.length ? documentsTable().where("roles").anyOf(holders.roles).toArray() : [],
  ]);
  return [...new Map([...byType, ...byRole].filter((r) => !r.deleted).map((r) => [r.id, r])).values()];
}

/** A Document's Link fields with `id` taken out — a `links` Field loses it, a `link` Field is emptied — or nothing when none holds it. */
function unlinked(row: Document, id: string): Record<string, unknown> | undefined {
  const patch: Record<string, unknown> = {};
  for (const f of fieldsOfDocument(row, documentTypeSync(row.type))) {
    if (!isLinkKind(f.kind)) continue;
    const v = row[f.key];
    if (Array.isArray(v) && v.includes(id)) patch[f.key] = v.filter((x) => x !== id);
    else if (v === id) patch[f.key] = "";
  }
  return Object.keys(patch).length ? patch : undefined;
}

/** Tombstone every live Document of a type matching a predicate (cascades: a Task's overrides, a Writing's Versions). */
export async function removeDocumentsWhere(type: string, pred: (d: Document) => boolean): Promise<void> {
  const rows = await documentsOf(type);
  for (const r of rows) if (pred(r)) await remove(DOCUMENTS, r.id);
}

/**
 * Patch plain fields of a Document (Bases, generic forms). Guarded fields are the caller's responsibility to exclude.
 * Given as a function, the patch is worked out from the Document as it is stored then; null leaves it alone.
 */
export function patchDocument(id: string, patch: Record<string, unknown> | ((current: Document) => Record<string, unknown> | null)): Promise<void> {
  // One Document's patches run one after another: each reads what the last one
  // wrote, so two quick edits to different keys (an alias, then a Relationship)
  // never write back each other's old value.
  return patchQueueOf(id)(async () => {
    const existing = await documentsTable().get(id);
    if (!existing || existing.deleted) return;
    const fields = typeof patch === "function" ? patch(existing) : patch;
    if (fields) await putDocument({ ...existing, ...fields } as DocumentInput);
  });
}

/** Rewrite a body from `before` to `after`, or leave it and say no: it has been edited since `before` was read, or Private has locked over it (ADR 0038). */
export async function rewriteBody(id: string, before: string, after: string): Promise<boolean> {
  if (!(await getDocument(id))) return false;
  let rewritten = false;
  await patchDocument(id, (current) => {
    if (current.body !== before) return null;
    rewritten = true;
    return { body: after };
  });
  return rewritten;
}

/** A Document's queue of patches, forgotten once it has drained. */
const patchQueues = new Map<string, { run: ReturnType<typeof editQueue>; pending: number }>();
function patchQueueOf(id: string): <T>(run: () => Promise<T>) => Promise<T> {
  return (run) => {
    let q = patchQueues.get(id);
    if (!q) patchQueues.set(id, (q = { run: editQueue(), pending: 0 }));
    const queue = q;
    queue.pending++;
    return queue.run(run).finally(() => {
      if (--queue.pending === 0 && patchQueues.get(id) === queue) patchQueues.delete(id);
    });
  };
}


/**
 * Move Documents into a Workspace, or out to the shared content with `""`.
 * The only way content crosses a separation boundary (ADR 0048) — a sealed box
 * you cannot put anything into is a box you cannot use, which is why this
 * ships with separation rather than after it.
 *
 * Reads the rows directly rather than through `gated`: moving *out* of the
 * current Workspace means writing rows the gate is about to stop showing, and
 * releasing a Workspace on delete means writing rows it never showed here.
 */
export async function moveDocumentsToWorkspace(ids: string[], workspace: string): Promise<void> {
  // A type may name what goes with its Documents (a Project's Tasks): moved in
  // the same act, so nothing is left behind pointing across the boundary.
  const all = new Set(ids);
  for (const id of ids) {
    const doc = await documentsTable().get(id);
    if (!doc || doc.deleted) continue;
    for (const f of (await documentTypeSync(doc.type)?.followers?.(doc)) ?? []) all.add(f);
  }
  const bodies: string[] = [];
  const moved: Document[] = [];
  for (const id of all) {
    const doc = await documentsTable().get(id);
    if (!doc || doc.deleted || (doc.workspace ?? "") === workspace) continue;
    await put<Document>(DOCUMENTS, { ...doc, workspace });
    moved.push({ ...doc, workspace });
    if (typeof doc.body === "string" && doc.body) bodies.push(doc.body);
  }
  // Attachments follow the Document that embeds them (ADR 0048). Left behind,
  // the moved body could not resolve its images, and "Clean up attachments"
  // in either Workspace took them for orphans. Moved before any type's hook
  // runs, so a hook that throws cannot split a Document from its attachments.
  if (bodies.length) {
    type AttachmentRow = SyncedRecord & { name: string; workspace?: string };
    const rows = await db().collection<AttachmentRow>(ATTACHMENTS).where("deleted").equals(0).toArray();
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const id of attachmentsFollowing(rows, bodies, workspace)) await put<AttachmentRow>(ATTACHMENTS, { ...byId.get(id)!, workspace });
  }
  // Each type then drops what its moved Documents left pointing across the
  // boundary (ADR 0118). The move itself is done: every hook runs, and the
  // first failure is reported once they have.
  let failure: { error: unknown } | null = null;
  for (const doc of moved) {
    try {
      await documentTypeSync(doc.type)?.onMove?.(doc, workspace);
    } catch (error) {
      failure ??= { error };
    }
  }
  if (failure) throw failure.error;
}

/** Ids of the live Attachments these bodies embed that are not in `workspace` yet. Pure. */
export function attachmentsFollowing(
  attachments: readonly { id: string; name: string; workspace?: string; deleted: 0 | 1 }[],
  bodies: readonly string[],
  workspace: string,
): string[] {
  const embedded = new Set<string>();
  for (const body of bodies) for (const l of extractLinks(body)) if (isImageEmbed(l)) embedded.add(normalizeName(l.name));
  return attachments.filter((a) => !a.deleted && (a.workspace ?? "") !== workspace && embedded.has(normalizeName(a.name))).map((a) => a.id);
}

/** Every Document a Workspace holds — ungated, for the move dialog and for release on delete. */
export async function documentsHeldBy(workspace: string): Promise<Document[]> {
  return (await documentsTable().where("workspace").equals(workspace).toArray()).filter((d) => !d.deleted);
}

/** Release everything a Workspace holds back to the shared content (ADR 0048's delete). */
export async function releaseWorkspaceDocuments(workspace: string): Promise<void> {
  if (!workspace) return;
  const held = await documentsHeldBy(workspace);
  await moveDocumentsToWorkspace(held.map((d) => d.id), "");
}
