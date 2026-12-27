import {
  addDays,
  allDocuments,
  allDocumentTypes,
  allWorkspaces,
  allCommands,
  allMacros,
  checkMacro,
  reasonLine,
  memoLookup,
  storeLookup,
  commandNavigates,
  isInvocable,
  reportMessage,
  runMacroHeadless,
  withMacros,
  type InvokeAgent,
  type MacroRecord,
  saveMacro,
  commandKey,
  createDocument,
  db,
  defaultFolder,
  defaultWorkspace,
  diffDays,
  documentTypeSync,
  getDocument,
  inPrivateFolder,
  invokeCommand,
  isVaultType,
  moveDocument,
  moveSurfaceItem,
  normalizeFolder,
  patchDocument,
  readCommandArgs,
  renameDocument,
  schedulableProviders,
  setCurrentWorkspace,
  surfaceItemsIn,
  timedProviders,
  whenProblem,
  TitleTaken,
  assertTitleFree,
  todayStr,
  typeFieldsOf,
  fieldsOfDocument,
  rolesOf,
  withRoleFields,
  type CommandArg,
  type Document,
  type DocumentTypeDef,
  type FieldDef,
  type MacroShape,
  type OwnedCommand,
  type Placement,
  type TimedItem,
  singularOf,
} from "@lifeline/core";
import { macroTools, TOOLS, type MacroTool } from "./tools";

/**
 * Tool handlers, run inside one Account's device worker (ADR 0062). Every
 * read goes through Core's gated store and every write through Core or the
 * owning App — the same paths a device's UI takes — so the agent can do
 * nothing a person at the app could not.
 *
 * Two rules are the server's own: the Private folder is never shown to or
 * written by an agent, whether or not the user has set a password for it; and
 * a Person's Addresses and Contact details are never shown to or written by
 * one either (the agent wall, ADR 0114). A Person's Pins are not offered: no
 * tool reads the map.
 */

type Args = Record<string, unknown>;

export class ToolError extends Error {}

/**
 * A refusal at the agent wall (ADR 0114): still the agent's mistake to read,
 * and also a line in the server's log (`logWallRefusal`), naming the type and
 * the key it tried, never a value.
 */
export class WallRefused extends ToolError {
  constructor(
    message: string,
    readonly wall: { type: string; key: string },
  ) {
    super(message);
  }
}

const AGENDA_MAX_DAYS = 62;

// --- Workspaces ---

async function enterWorkspace(ref: unknown): Promise<void> {
  const list = await allWorkspaces();
  if (ref === undefined || ref === null || ref === "") {
    setCurrentWorkspace(defaultWorkspace(list)?.id ?? "");
    return;
  }
  const want = String(ref).trim().toLowerCase();
  const ws = list.find((w) => w.id === ref) ?? list.find((w) => w.name.trim().toLowerCase() === want);
  if (!ws) throw new ToolError(`No Workspace “${ref}”. Known: ${list.map((w) => w.name).join(", ") || "none"}`);
  setCurrentWorkspace(ws.id);
}

// --- Documents ---

function isAgentVisible(doc: Pick<Document, "folder" | "type">): boolean {
  if (inPrivateFolder(doc.folder)) return false;
  return !documentTypeSync(doc.type)?.internal;
}

/**
 * The agent wall (ADR 0114): the keys of a type's Documents an agent never
 * reads or writes — a Person's Addresses and Contact details, current and
 * former — as the type declares them (`agentWalled`), whatever Fields it has.
 */
function walledKeys(typeId: string): readonly string[] {
  return documentTypeSync(typeId)?.agentWalled ?? [];
}

/**
 * Every Timed provider's items in a range, less those an agent may not see:
 * an item that is part of a Document (a Person's Occasion) shows only when
 * that Document does.
 */
async function agentTimedItems(range: { start: string; end: string }): Promise<TimedItem[]> {
  const out: TimedItem[] = [];
  for (const p of timedProviders()) {
    if (!p.itemsIn) continue;
    for (const it of await p.itemsIn(range)) {
      if (it.docId) {
        const doc = await getDocument(it.docId);
        if (!doc || !isAgentVisible(doc)) continue;
      }
      out.push(it);
    }
  }
  return out;
}

/**
 * Where a Timed item happens, as an agent reads it (an Event's At, ADR 0128):
 * the Place's or Person's id and title, with the Fields its type gives a
 * search hit (a Place's Kind and address, `searchFields`); never a Person's
 * Address (ADR 0114: a Person gives none, and the wall holds besides), and
 * nothing when that Document is gone or hidden from agents.
 */
async function agentAt(it: TimedItem): Promise<{ id: string; title: string; fields?: Record<string, unknown> } | undefined> {
  if (!it.at) return undefined;
  const doc = await getDocument(it.at.docId);
  if (!doc || doc.deleted || !isAgentVisible(doc)) return undefined;
  const fields = searchFieldsOf(doc);
  return fields ? { id: doc.id, title: doc.title, fields } : { id: doc.id, title: doc.title };
}

/** What the agenda calls a Timed item. */
function agendaKind(it: TimedItem): "block" | "occasion" | "deadline" | "event" {
  if (it.background) return "block";
  if (it.marker) return it.occasion ? "occasion" : "deadline";
  return "event";
}

/** The Document as an agent may see it: the stored one, less its walled keys. Never written back. */
function agentView(doc: Document): Document {
  const walled = walledKeys(doc.type);
  if (!walled.some((k) => k in doc)) return doc;
  return Object.fromEntries(Object.entries(doc).filter(([k]) => !walled.includes(k))) as Document;
}

/**
 * Refuse a write that names a walled key: a Field, a Command's or a Macro
 * step's argument. One check for every way in, so a tool or Command added
 * later is behind the wall without knowing it is there. A Command or a Macro
 * step names no type, so its arguments are checked against every type's wall;
 * a Document's Fields only against its own type's (`types`), so another type
 * may have a Field called "addresses" of its own.
 */
function refuseWalled(keys: readonly string[], types: readonly DocumentTypeDef[] = allDocumentTypes()): void {
  for (const t of types) {
    const hit = t.agentWalled?.find((k) => keys.includes(k));
    if (!hit) continue;
    const label = t.fields.find((f) => f.key === hit)?.label ?? hit;
    throw new WallRefused(`A ${singularOf(t)}'s ${label} are never written by an agent: the user types them in Lifeline`, { type: t.id, key: hit });
  }
}

/** Fields an agent may set directly: what a Base lets a person edit (ADR 0020). */
function isWritableField(f: FieldDef): boolean {
  return !f.guarded && !f.hidden && f.kind !== "json";
}

/** Whether create_document may make a Document of this type: the types the Vault creates generically, and user-defined ones. */
function isCreatable(def: DocumentTypeDef): boolean {
  return !def.internal && def.titleRule !== "derived" && (isVaultType(def) || !def.builtIn);
}

function fieldArg(f: FieldDef): CommandArg {
  const kind: CommandArg["kind"] =
    f.kind === "links" ? "list" : f.kind === "datetime" || f.kind === "url" ? "text" : f.kind === "geo" ? "json" : f.kind;
  return { key: f.key, label: f.label, kind, options: f.options, linkType: f.linkType, linkRole: f.linkRole };
}

/** Check type fields the way a Base would accept them; null clears a field. Throws on guarded or unknown keys. */
async function readFields(def: DocumentTypeDef, raw: Args): Promise<Args> {
  refuseWalled(Object.keys(raw), [def]);
  const byKey = new Map(def.fields.map((f) => [f.key, f]));
  for (const key of Object.keys(raw)) {
    const f = byKey.get(key);
    if (!f) throw new ToolError(`${def.label} has no field “${key}”. Fields: ${def.fields.filter(isWritableField).map((x) => x.key).join(", ")}`);
    if (!isWritableField(f)) throw new ToolError(`“${f.label}” is ${f.guarded ? "guarded: only the App's own tools change it" : "not editable directly"}`);
  }
  const clears = Object.keys(raw).filter((k) => raw[k] === null);
  for (const k of clears) if (byKey.get(k)!.required) throw new ToolError(`“${byKey.get(k)!.label}” is required`);
  const set = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== null));
  const checked = await readCommandArgs(def.fields.filter((f) => f.key in set).map(fieldArg), set, isAgentVisible).catch((e: Error) => {
    throw new ToolError(e.message);
  });
  return { ...checked, ...Object.fromEntries(clears.map((k) => [k, null])) };
}

function summary(doc: Document, query?: string) {
  const body = typeof doc.body === "string" ? doc.body : "";
  let snippet: string | undefined;
  if (body) {
    const at = query ? body.toLowerCase().indexOf(query.toLowerCase().split(/\s+/)[0] ?? "") : 0;
    const from = Math.max(0, at - 60);
    snippet = (from > 0 ? "…" : "") + body.slice(from, from + 200).replace(/\s+/g, " ").trim() + (body.length > from + 200 ? "…" : "");
  }
  return { id: doc.id, type: doc.type, title: doc.title, folder: doc.folder || undefined, tags: doc.tags.length ? doc.tags : undefined, updatedAt: doc.updatedAt, snippet, fields: searchFieldsOf(doc) };
}

/** The Fields a type gives with its search hits (`searchFields`, a Place's address), the walled ones never; none when it gives none. */
function searchFieldsOf(stored: Document): Record<string, unknown> | undefined {
  const keys = documentTypeSync(stored.type)?.searchFields;
  if (!keys?.length) return undefined;
  const doc = agentView(stored);
  const out = Object.fromEntries(keys.flatMap((k) => (doc[k] === undefined || doc[k] === "" || doc[k] === null ? [] : [[k, doc[k]]])));
  return Object.keys(out).length ? out : undefined;
}

/**
 * The Document less the links an agent may not follow: a link Field's id
 * whose target is hidden from agents (a Person in the Private folder an Event
 * is At or With) is left out, by the check `agenda` makes of an At. A target
 * that is gone keeps its id: there is nothing behind it to hide.
 */
function withoutHiddenLinks(doc: Document, hidden: (id: string) => boolean): Document {
  let out: Document | undefined;
  for (const f of fieldsOfDocument(doc, documentTypeSync(doc.type))) {
    const v = doc[f.key];
    if (f.kind === "link" && typeof v === "string" && v && hidden(v)) (out ??= { ...doc })[f.key] = "";
    if (f.kind === "links" && Array.isArray(v) && v.some((id) => typeof id === "string" && hidden(id))) (out ??= { ...doc })[f.key] = v.filter((id) => !(typeof id === "string" && hidden(id)));
  }
  return out ?? doc;
}

/** Which of a Document's link targets are hidden from agents, read from the store. */
async function hiddenLinksOf(doc: Document): Promise<(id: string) => boolean> {
  const ids = fieldsOfDocument(doc, documentTypeSync(doc.type)).flatMap((f) => {
    const v = doc[f.key];
    return f.kind === "link" && typeof v === "string" && v ? [v] : f.kind === "links" && Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  });
  const hidden = new Set<string>();
  for (const id of new Set(ids)) {
    const target = await getDocument(id);
    if (target && !isAgentVisible(target)) hidden.add(id);
  }
  return (id) => hidden.has(id);
}

function full(stored: Document, unseen: (id: string) => boolean = () => false) {
  const doc = withoutHiddenLinks(agentView(stored), unseen);
  const def = documentTypeSync(doc.type);
  const hidden = new Set(fieldsOfDocument(doc, def).filter((f) => f.hidden).map((f) => f.key));
  const roles = rolesOf(doc).map((r) => r.label);
  const fields = Object.fromEntries(Object.entries(typeFieldsOf(doc)).filter(([k, v]) => !hidden.has(k) && k !== "owner" && v !== undefined && v !== ""));
  return {
    id: doc.id,
    type: doc.type,
    title: doc.title,
    folder: doc.folder,
    tags: doc.tags,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    roles: roles.length ? roles : undefined,
    fields,
    body: def?.body === "none" || !doc.body ? undefined : doc.body,
  };
}

function haystack(stored: Document, hidden: (id: string) => boolean): string {
  const doc = withoutHiddenLinks(agentView(stored), hidden);
  const parts = [doc.title, typeof doc.body === "string" ? doc.body : ""];
  for (const v of Object.values(typeFieldsOf(doc))) if (typeof v === "string") parts.push(v);
  return parts.join("\n").toLowerCase();
}

async function visibleDocument(id: unknown): Promise<Document> {
  const doc = await getDocument(String(id));
  if (!doc || !isAgentVisible(doc)) throw new ToolError(`No Document ${id} in this Workspace`);
  return doc;
}

/**
 * The Document `get_document` answers with (ADR 0098): the one asked for, or,
 * for an internal Document whose type names an owner, that owner — a Lane
 * answers as its Project. The owner must itself be visible to an agent.
 */
async function describedDocument(id: unknown): Promise<Document> {
  const doc = await getDocument(String(id));
  const def = doc ? documentTypeSync(doc.type) : undefined;
  const answer = doc && def?.internal && def.owner && !inPrivateFolder(doc.folder) ? await def.owner(doc) : doc;
  if (!answer || !isAgentVisible(answer)) throw new ToolError(`No Document ${id} in this Workspace`);
  return answer;
}

/**
 * A title refused as an agent reads it: the Document that has it named with
 * its id, so the agent can use that one instead — unless that one is hidden
 * from agents, which a refusal never names.
 */
function titleRefusal(e: unknown): ToolError {
  if (e instanceof TitleTaken) return new ToolError(isAgentVisible(e.existing) ? `${e.message} (id ${e.existing.id})` : `“${e.title}” is already taken`);
  return new ToolError(e instanceof Error ? e.message : String(e));
}

function assertNotPrivate(folder: string): void {
  if (inPrivateFolder(normalizeFolder(folder))) throw new ToolError("The Private folder is out of an agent's reach");
}

// --- Contracts ---

function schedulable(appId: unknown) {
  const p = schedulableProviders().find((x) => x.appId === appId);
  if (!p) throw new ToolError(`No App “${appId}” has Schedulable items`);
  return p;
}

function timed(appId: unknown) {
  return timedProviders().find((x) => x.appId === appId);
}

/** The day-only pin Core keeps for an App that owns no moves. */
async function dayPinOf(appId: string, itemId: string): Promise<string | undefined> {
  const pins = await db().collection<Placement>("placements").where("[appId+itemId]").equals([appId, itemId]).toArray();
  return pins.find((p) => !p.deleted && !p.start)?.id;
}

// --- Macros (ADR 0092) ---

/**
 * The registry a Macro is checked and run against, as in the app
 * (`withMacros`): the Apps' Commands and the user's Macros, so a Macro as a
 * step is refused as one.
 */
async function registry(macros?: readonly MacroRecord[]): Promise<OwnedCommand[]> {
  return withMacros(allCommands(), macros ?? (await allMacros()));
}

/** The tools of the Account's headless Macros, as the server lists them (see tools.ts `macroTools`). */
export async function listMacroTools(): Promise<MacroTool[]> {
  const macros = await allMacros();
  return macroTools(macros, await registry(macros));
}

/** A Macro step handing a walled part to a Command is refused, written or run by an agent (ADR 0114). */
function assertMacroOutsideWall(macro: MacroShape): void {
  for (const step of macro.steps ?? []) refuseWalled(Object.keys(step.args ?? {}));
}

/**
 * Check a Macro an agent wrote exactly as the app's editor does, with fixed
 * links looked up in the Workspace the call is in, among the Documents the
 * agent may see: one naming a hidden Document names nothing (ADR 0114).
 */
async function assertFine(macro: MacroShape): Promise<void> {
  assertMacroOutsideWall(macro);
  const check = await checkMacro(macro, await registry(), storeLookup(isAgentVisible));
  if (!check.ok) throw new ToolError(`“${macro.name}” would be broken: ${check.reasons.map(reasonLine).join("; ")}`);
}

/** Run a Macro's tool headless, handing the agent the run's own report: every step's outcome, not only the sentence. */
async function runMacroTool(tool: MacroTool, args: Args, agent: InvokeAgent): Promise<unknown> {
  const macros = await allMacros();
  const macro = macros.find((m) => m.id === tool.macro);
  if (!macro) throw new ToolError(`Macro ${tool.name} is gone`);
  assertMacroOutsideWall(macro);
  try {
    const report = await runMacroHeadless(macro, await registry(macros), args, { agent, sees: isAgentVisible });
    return { message: reportMessage(report), report: { name: report.name, steps: report.steps } };
  } catch (e) {
    throw new ToolError((e as Error).message);
  }
}

function describeCommand(c: OwnedCommand) {
  return {
    command: commandKey(c),
    title: c.title,
    headless: isInvocable(c) || undefined,
    navigates: commandNavigates(c) || undefined,
    args: isInvocable(c) ? c.args.map((a) => ({ key: a.key, label: a.label, kind: a.kind, required: a.required || undefined, options: a.options?.map((o) => o.value), hint: a.hint })) : undefined,
  };
}

// --- the handlers ---

const handlers: Record<string, (a: Args) => Promise<unknown>> = {
  async list_macros(a) {
    const macros = await allMacros();
    const all = await registry(macros);
    const tools = macroTools(macros, all);
    const lookup = memoLookup(storeLookup(isAgentVisible));
    const list = await Promise.all(
      macros.map(async (m) => {
        const check = await checkMacro(m, all, lookup);
        return { id: m.id, name: m.name, builtin: m.builtin, steps: m.steps, tool: tools.find((t) => t.macro === m.id)?.name, broken: check.ok ? undefined : check.reasons.map(reasonLine) };
      }),
    );
    // The Commands a step may name: the Apps' own (a Macro is never a step).
    return { macros: list, commands: a.commands ? allCommands().map(describeCommand) : undefined };
  },

  async create_macro(a) {
    const macro = { name: String(a.name).trim(), steps: a.steps as MacroShape["steps"] };
    await assertFine(macro);
    const saved = await saveMacro(macro);
    return { id: saved.id, message: `Created the Macro “${saved.name}”` };
  },

  async update_macro(a) {
    const existing = (await allMacros()).find((m) => m.id === a.id);
    if (!existing) throw new ToolError(`No Macro ${a.id}`);
    const macro = { ...existing, name: a.name === undefined ? existing.name : String(a.name).trim(), steps: (a.steps as MacroShape["steps"] | undefined) ?? existing.steps };
    await assertFine(macro);
    await saveMacro(macro);
    return { id: existing.id, message: `Updated the Macro “${macro.name}”` };
  },

  async list_workspaces() {
    const list = await allWorkspaces();
    const def = defaultWorkspace(list);
    return list.map((w) => ({ id: w.id, name: w.name, separated: !!w.separated, default: w.id === def?.id || undefined }));
  },

  async list_types(a) {
    const types = allDocumentTypes().filter((t) => !t.internal);
    const one = a.type ? types.find((t) => t.id === a.type) : undefined;
    if (a.type && !one) throw new ToolError(`No type “${a.type}”. Known: ${types.map((t) => t.id).join(", ")}`);
    return (one ? [one] : types).map((t) => {
      const walled = walledKeys(t.id);
      const fields = t.fields.filter((f) => !f.hidden && !walled.includes(f.key));
      return {
        id: t.id,
        label: t.label,
        app: t.appId,
        creatable: isCreatable(t) || undefined,
        body: t.body,
        fields: one
          ? fields.map((f) => ({ key: f.key, label: f.label, kind: f.kind, options: f.options?.map((o) => o.value), guarded: f.guarded || undefined, required: f.required || undefined }))
          : fields.map((f) => f.key + (f.guarded ? " (guarded)" : "")),
      };
    });
  },

  async search_documents(a) {
    const words = String(a.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const folder = a.folder === undefined ? undefined : normalizeFolder(String(a.folder));
    const tag = a.tag === undefined ? undefined : String(a.tag).toLowerCase().replace(/^#/, "");
    const limit = Number(a.limit ?? 20);
    const all = await allDocuments();
    const unseen = new Set(all.filter((d) => !isAgentVisible(d)).map((d) => d.id));
    const hidden = (id: string) => unseen.has(id);
    const hits = all
      .filter(isAgentVisible)
      .filter((d) => !a.type || d.type === a.type)
      .filter((d) => !tag || d.tags.includes(tag))
      .filter((d) => folder === undefined || d.folder === folder || d.folder.startsWith(`${folder}/`))
      .filter((d) => {
        if (!words.length) return true;
        const h = haystack(d, hidden);
        return words.every((w) => h.includes(w));
      })
      .sort((x, y) => (y.updatedAt > x.updatedAt ? 1 : -1));
    return { total: hits.length, documents: hits.slice(0, limit).map((d) => summary(d, a.query as string | undefined)) };
  },

  async get_document(a) {
    const doc = await describedDocument(a.id);
    const def = documentTypeSync(doc.type);
    const answer = full(doc, await hiddenLinksOf(doc));
    return def?.describe ? { ...answer, detail: await def.describe(agentView(doc)) } : answer;
  },

  async people_upcoming(a) {
    const from = (a.from as string | undefined) ?? todayStr();
    const days = Math.max(0, Math.floor(Number(a.days ?? 30)));
    const occasions = [];
    for (const it of await agentTimedItems({ start: from, end: addDays(from, days) })) {
      if (!it.occasion) continue;
      const person = it.docId ? await getDocument(it.docId) : undefined;
      occasions.push({ personId: it.docId, name: person?.title, title: it.title, date: it.date, inDays: diffDays(from, it.date), age: it.age ?? null });
    }
    return { from, days, occasions };
  },

  async agenda(a) {
    const start = (a.start as string | undefined) ?? todayStr();
    const end = (a.end as string | undefined) ?? addDays(start, 6);
    if (end < start) throw new ToolError("end is before start");
    if (diffDays(start, end) >= AGENDA_MAX_DAYS) throw new ToolError(`At most ${AGENDA_MAX_DAYS} days at a time`);
    const range = { start, end };
    const { items, pool } = await surfaceItemsIn(range);
    const timedItems = [];
    for (const it of await agentTimedItems(range)) {
      if (it.background && !a.blocks) continue;
      const at = await agentAt(it);
      timedItems.push({ kind: agendaKind(it), appId: it.appId, itemId: it.itemId, title: it.title, date: it.date, start: it.start ?? undefined, end: it.end ?? undefined, subtitle: it.subtitle, at, age: it.occasion ? it.age : undefined, tags: it.tags?.length ? it.tags : undefined });
    }
    const work = items.map((it) => ({
      kind: it.start ? "time-block" : "item",
      appId: it.appId,
      itemId: it.itemId,
      title: it.title,
      date: it.displayDate,
      start: it.start ?? undefined,
      end: it.end ?? undefined,
      urgency: it.urgency === "none" ? undefined : it.urgency,
      done: it.completedOn ?? undefined,
      estimateMin: it.estimateMin ?? undefined,
      subtitle: it.subtitle,
      tags: it.tags?.length ? it.tags : undefined,
    }));
    const days: Record<string, unknown[]> = {};
    for (const x of [...timedItems, ...work].sort((p, q) => (p.date + (p.start ?? "")).localeCompare(q.date + (q.start ?? "")))) {
      (days[x.date] ??= []).push({ ...x, date: undefined });
    }
    return {
      today: todayStr(),
      range,
      days,
      unplanned: pool.filter((p) => !p.completedOn).map((p) => ({ appId: p.appId, itemId: p.itemId, title: p.title, estimateMin: p.estimateMin ?? undefined, tags: p.tags?.length ? p.tags : undefined })),
    };
  },

  async complete_item(a) {
    const on = (a.on as string | undefined) ?? todayStr();
    // The App's refusal (a day still to come, ADR 0142) is Claude's to read, as a Command's is.
    await schedulable(a.appId)
      .complete(String(a.itemId), on)
      .catch((e: Error) => {
        throw new ToolError(e.message);
      });
    return { message: `Completed ${a.appId}/${a.itemId} on ${on}` };
  },

  async move_item(a) {
    const appId = String(a.appId);
    const itemId = String(a.itemId);
    const to = (a.to as string | null) ?? null;
    const sp = schedulableProviders().find((p) => p.appId === appId);
    if (sp) {
      if (to === null && !sp.move && !(await dayPinOf(appId, itemId))) throw new ToolError("That item has no planned day to take it off");
      await moveSurfaceItem({ appId, itemId, placementId: await dayPinOf(appId, itemId), start: null }, to);
      return { message: to ? `Moved ${appId}/${itemId} to ${to}` : `Took ${appId}/${itemId} off its day` };
    }
    const tp = timed(appId);
    if (!tp?.move) throw new ToolError(`Items of “${appId}” cannot be moved`);
    if (to === null) throw new ToolError("A timed item always has a day");
    await tp.move(itemId, to);
    return { message: `Moved ${appId}/${itemId} to ${to}` };
  },

  async reschedule_timed(a) {
    const tp = timed(a.appId);
    if (!tp?.reschedule) throw new ToolError(`Items of “${a.appId}” cannot be rescheduled`);
    const start = (a.start as string | undefined) ?? null;
    const end = (a.end as string | undefined) ?? null;
    const date = String(a.date);
    const endDate = (a.endDate as string | undefined) ?? (start ? date : undefined);
    const when = { date, start, ...(endDate ? { endDate } : {}), end };
    // The one span rule (ADR 0090), the same the Event form and the add-event Command ask.
    const problem = whenProblem(when);
    if (problem) throw new ToolError(problem);
    await tp.reschedule(String(a.itemId), when);
    const endDay = endDate && endDate !== date ? `${endDate} ` : "";
    return { message: `Rescheduled ${a.appId}/${a.itemId} to ${date}${start ? ` ${start}${end ? `–${endDay}${end}` : ""}` : " (all day)"}` };
  },

  async create_document(a) {
    const def = documentTypeSync(String(a.type));
    if (!def) throw new ToolError(`No type “${a.type}”`);
    if (!isCreatable(def)) {
      const tools = TOOLS.filter((t) => t.command?.startsWith(`${def.appId}.`)).map((t) => t.name);
      throw new ToolError(`${def.label} belong to the ${def.appId} App and are created through its own tools${tools.length ? `: ${tools.join(", ")}` : " (none can run headless yet)"}`);
    }
    // Resolve the folder the way createDocument would, and refuse Private before anything is written.
    const folder = a.folder !== undefined ? normalizeFolder(String(a.folder)) : defaultFolder(def.id, String(a.title).trim(), def.folder ?? "");
    if (inPrivateFolder(folder)) {
      throw new ToolError(a.folder !== undefined ? "The Private folder is out of an agent's reach" : "The type's default folder is Private, out of an agent's reach");
    }
    const fields = await readFields(def, (a.fields as Args | undefined) ?? {});
    // `tags` rides along with the fields: createDocument hands both to putDocument, which normalises them.
    const doc = await createDocument({
      type: def.id,
      title: String(a.title),
      folder,
      body: a.body as string | undefined,
      fields: a.tags ? { ...fields, tags: a.tags } : fields,
    }).catch((e: Error) => {
      throw new ToolError(e.message);
    });
    return { id: doc.id, message: `Created ${def.label.toLowerCase().replace(/s$/, "")} “${doc.title}”${doc.folder ? ` in ${doc.folder}` : ""}` };
  },

  async update_document(a) {
    let doc = await visibleDocument(a.id);
    const def = documentTypeSync(doc.type);
    if (!def) throw new ToolError(`Unknown type “${doc.type}”`);
    const refused = def.agentEditRefusal?.(doc);
    if (refused) throw new ToolError(refused);
    // Check everything first, so a refused field never leaves a half-applied move or rename behind.
    const move = a.folder !== undefined && normalizeFolder(String(a.folder)) !== doc.folder;
    if (move) assertNotPrivate(String(a.folder));
    const rename = a.title !== undefined && String(a.title).trim() !== doc.title;
    if (rename && def.titleRule === "derived") throw new ToolError(`${def.label} take their title from their fields`);
    if (move || rename) {
      // The same clashes moveDocument and renameDocument refuse, checked up front: per folder, or in every folder for a type whose titles are unique (a Place's).
      const docs = await allDocuments();
      const folder = move ? normalizeFolder(String(a.folder)) : doc.folder;
      const title = String(a.title ?? "").trim();
      try {
        if (move) assertTitleFree(docs, doc.type, folder, doc.title, doc.id);
        if (rename && title) assertTitleFree(docs, doc.type, folder, title, doc.id);
      } catch (e) {
        throw titleRefusal(e);
      }
    }
    // A worn Role's Fields (ADR 0069) are written like the type's own.
    const patch: Args = await readFields(withRoleFields(doc, def) ?? def, (a.fields as Args | undefined) ?? {});
    if (a.body !== undefined) {
      if (def.body === "none") throw new ToolError(`${def.label} have no body`);
      patch.body = a.body;
    }
    if (a.tags !== undefined) patch.tags = a.tags;

    const changed: string[] = [];
    if (move) {
      await moveDocument(doc, String(a.folder)).catch((e: Error) => {
        throw new ToolError(e.message);
      });
      changed.push("folder");
      doc = await visibleDocument(a.id);
    }
    if (rename) {
      await renameDocument(doc, String(a.title)).catch((e: Error) => {
        throw titleRefusal(e);
      });
      changed.push("title");
    }
    if (Object.keys(patch).length) {
      await patchDocument(doc.id, patch);
      changed.push(...Object.keys(patch));
    }
    return { id: doc.id, message: changed.length ? `Updated ${changed.join(", ")}` : "Nothing to change" };
  },
};

/** Run one tool for the agent calling (its client's name, when known). Command tools run the App's Command through Core's argument check. */
export async function runTool(name: string, args: Args, agent: InvokeAgent = {}): Promise<unknown> {
  const spec = TOOLS.find((t) => t.name === name);
  const macro = spec ? undefined : (await listMacroTools()).find((t) => t.name === name);
  if (!spec && !macro) throw new ToolError(`Unknown tool ${name}`);
  const { workspace, ...rest } = args;
  await enterWorkspace(workspace);
  if (!spec) return runMacroTool(macro!, rest, agent);
  if (spec.command) {
    const def = allCommands().find((c) => c.id === spec.command);
    if (!def) throw new ToolError(`Command ${spec.command} is gone`);
    // No Command takes a walled part, whatever its signature grows (ADR 0114).
    refuseWalled(Object.keys(rest));
    return invokeCommand(def, rest, { agent, sees: isAgentVisible }).catch((e: Error) => {
      throw new ToolError(e.message);
    });
  }
  const handler = handlers[name];
  if (!handler) throw new ToolError(`Tool ${name} has no handler`);
  return handler(rest);
}
