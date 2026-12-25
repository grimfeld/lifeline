import { useMemo } from "react";
import { extractLinks, isImageEmbed, normalizeName, type WikiLink } from "../markdown";
import { docPath, normalizeFolder } from "../folders";
import { aliasesOf, displayTitle, isLinkKind, membersOnDay, singularOf, spanCovers, type Document, type DocumentTypeDef, type MemberSpan } from "./types";
import { useAllDocuments, useAllDocumentsFresh } from "./store";
import { fieldsOfDocument } from "./roles";
import { usePrivateLockedRefs, usePrivateLockedRefsFresh, type PrivateLockedRefs } from "../private";
import type { DateStr } from "../dates";
import { sourceDays } from "./sourceDays";

const NO_LOCKED: PrivateLockedRefs = { names: new Set(), ids: new Set() };
import { useDocumentTypes } from "./registry";
import { docHref } from "./href";

/** What a wikilink points at (ADR 0018/0019): a Document, or nothing yet. */
/** A link's target: a Document, nothing yet, or a Document behind the locked Private folder (ADR 0038 — a lock, never a hole). */
export type LinkRef = { kind: "doc"; id: string; type: string } | { kind: "unresolved"; name: string } | { kind: "locked"; name: string };

export interface ResolvedLink {
  link: WikiLink;
  ref: LinkRef;
}

export interface Backlink {
  /** The referring Document. */
  sourceId: string;
  /** Text around the mention ("" for a Link field). */
  context: string;
  /** Key of the Link field that holds the reference, for field-based backlinks. */
  field?: string;
}

/**
 * What reaches a Document (ADR 0117): a Backlink, or a link to a Document it
 * is a member of (a Household), marked with what it came via.
 */
export interface Reach extends Backlink {
  /** The Document whose link this is (the Household), when it is not a link to this one. */
  via?: string;
  /** For a `via` reach from a dated source: the source's days on which this one was a member. */
  days?: DateStr[];
}

export interface LinkName {
  name: string;
  /** What to write in `[[…]]` to reach the target unambiguously: its title, or `Folder/Title` when the title is shared. */
  canonical: string;
  ref: LinkRef;
  subtitle?: string;
  /** Type id of the target (for badges in the completer). */
  type: string;
}

export interface LinkIndex {
  docs: Document[];
  /**
   * The Documents whose links count for anyone else: `docs` less the internal
   * types' (see `originatesLinks`). Backlinks, Ghosts and tags are already
   * derived from these; the Unlinked-mention scanner walks them too.
   */
  linkSources: Document[];
  byId: Map<string, Document>;
  /** Resolve a name as written in [[…]] (with an optional `type:` prefix). The first target when a name expands to several. */
  resolve(name: string): LinkRef;
  /** Every target a written name stands for (ADR 0032) — several when a type's expander splits it. */
  resolveAll(name: string): LinkRef[];
  linksFrom(docId: string): ResolvedLink[];
  backlinksTo(docId: string): Backlink[];
  /**
   * What reaches a Document (ADR 0117): its Backlinks, then a link to each
   * Document that counts it among its `linkable.members` on the source's day
   * (on every day for a source with none of its own), marked `via` that
   * Document. A source is there once: as the direct link when it is one, else
   * through the first such Document, on every day any of them counts.
   */
  reaches(docId: string): Reach[];
  /** Who a Document stood for on a day (ADR 0117): the members its `linkable.members` spans cover, none for a type with no members. */
  membersOn(docId: string, day: DateStr): string[];
  /** Normalised unresolved names → ids of the Documents mentioning them. */
  unresolved: Map<string, string[]>;
  /** Tag → ids of the Documents carrying it. */
  tags: Map<string, string[]>;
  /** Titles + aliases of every linkable Document, for autocomplete. */
  names(): LinkName[];
  /** The subset of `names()` that may be offered as Unlinked mentions (types opt out with `linkable.mentions: false`). */
  mentionNames(): LinkName[];
}

/** The line around a span, clipped to `radius` chars each side: backlink and mention context. */
export function contextAround(text: string, from: number, to: number, radius = 60): string {
  const start = Math.max(0, text.lastIndexOf("\n", from) + 1, from - radius);
  const endNl = text.indexOf("\n", to);
  const end = Math.min(text.length, endNl === -1 ? text.length : endNl, to + radius);
  return (start > 0 && text[start - 1] !== "\n" ? "…" : "") + text.slice(start, end).trim() + (end < text.length && text[end] !== "\n" ? "…" : "");
}

/** Whether a type's Documents are wikilink targets at all (internal types never are). */
export function isLinkable(def: DocumentTypeDef | undefined): boolean {
  if (!def) return false;
  if (def.internal) return false;
  return !!def.linkable;
}

/**
 * Whether a Document's own links are anyone else's business. An internal type's
 * Documents exist only in service of another (CONTEXT.md) — a Writing's
 * Versions are snapshots of its prose, a Chore's completions hang off the Chore
 * — so what they say is the owner's, counted once there already. Counting it
 * again under their own names is how a note ends up with the same Unlinked
 * mention from a Writing and each of its twelve Versions. They are targets of
 * nothing (`isLinkable`) and now sources of nothing: a Version is only ever
 * seen from the Writing it belongs to.
 */
function originatesLinks(def: DocumentTypeDef | undefined): boolean {
  return !def?.internal;
}

/** A wikilink as a body writes it, with the text around it: what a body says, before anything is resolved. */
interface WrittenLink {
  link: WikiLink;
  context: string;
}

/**
 * The links a body writes, per Document object. The store hands back the same
 * object while a Document is unchanged (`reuseUnchanged`), so a vault's bodies
 * are parsed once, not once per change to any of them.
 */
const written = new WeakMap<Document, WrittenLink[]>();

function writtenLinks(d: Document): WrittenLink[] {
  let out = written.get(d);
  if (!out) {
    const body = typeof d.body === "string" ? d.body : "";
    // An image embed points at an Attachment (ADR 0037), not a Document: never unresolved, never a Ghost.
    out = body ? extractLinks(body).filter((l) => !isImageEmbed(l)).map((link) => ({ link, context: contextAround(body, link.from, link.to) })) : [];
    written.set(d, out);
  }
  return out;
}

/** What resolves a written name: the linkable Documents by path, title and alias. Built from every Document. */
interface Targets {
  defs: Map<string, DocumentTypeDef>;
  byId: Map<string, Document>;
  /** The linkable Documents. */
  targets: Document[];
  resolve(name: string): LinkRef;
  resolveAll(name: string): LinkRef[];
  ref(id: string): LinkRef;
  titleOf(d: Document): string;
}

/** What one Document adds to the index, given the Targets. */
interface Contribution {
  links: ResolvedLink[];
  backlinks: { to: string; backlink: Backlink }[];
  /** Normalised unresolved names, each once. */
  unresolved: string[];
  tags: string[];
}

/**
 * Everything about a Document the Targets read. Two Documents with the same
 * key resolve every name the same way, so a change that keeps it (a body
 * typed into) leaves every other Document's links as they were.
 */
function targetKey(d: Document, defs: Map<string, DocumentTypeDef>): string {
  const def = defs.get(d.type);
  return [d.type, d.folder, displayTitle(d, def), ...aliasesOf(d, def)].join("\u0000");
}

function buildTargets(docs: Document[], types: DocumentTypeDef[], locked: PrivateLockedRefs): Targets {
  const defs = new Map(types.map((t) => [t.id, t]));
  const typeByWord = new Map<string, string>();
  for (const t of types) {
    typeByWord.set(normalizeName(t.id), t.id);
    typeByWord.set(normalizeName(t.label), t.id);
    typeByWord.set(normalizeName(singularOf(t)), t.id);
  }
  const byId = new Map(docs.map((d) => [d.id, d]));
  const targets = docs.filter((d) => isLinkable(defs.get(d.type)));
  const depth = (d: Document) => (d.folder ? d.folder.split("/").length : 0);
  const titleOf = (d: Document) => displayTitle(d, defs.get(d.type));

  const byPath = new Map<string, string>();
  const byTitle = new Map<string, string>();
  const byAlias = new Map<string, string>();
  const byTypeTitle = new Map<string, string>();
  const byTypeAlias = new Map<string, string>();
  for (const d of targets) {
    const title = titleOf(d);
    byPath.set(normalizeName(docPath({ folder: d.folder, title })), d.id);
    const key = normalizeName(title);
    const cur = byTitle.get(key);
    if (!cur || depth(d) < depth(byId.get(cur)!)) byTitle.set(key, d.id);
    const tk = `${d.type}:${key}`;
    if (!byTypeTitle.has(tk)) byTypeTitle.set(tk, d.id);
    for (const a of aliasesOf(d, defs.get(d.type))) {
      const k = normalizeName(a);
      if (!byAlias.has(k)) byAlias.set(k, d.id);
      const tak = `${d.type}:${k}`;
      if (!byTypeAlias.has(tak)) byTypeAlias.set(tak, d.id);
    }
  }

  // A Document's type is part of its target key, so a patched index's Documents keep the type read here.
  const types0 = new Map(docs.map((d) => [d.id, d.type]));
  const ref = (id: string): LinkRef => ({ kind: "doc", id, type: types0.get(id) ?? "" });
  const expanders = types.filter((t) => typeof t.linkable === "object" && t.linkable.expand).map((t) => ({ type: t.id, expand: (t.linkable as { expand: (n: string) => string[] | null }).expand }));

  /**
   * Every target a written name stands for (ADR 0032): a type's expander may
   * turn one name into several of its titles (a scripture range). Titles it
   * names that do not exist yet come back unresolved under their canonical
   * name, so Ghost nodes and on-demand creation see the real titles.
   */
  function resolveAll(name: string): LinkRef[] {
    for (const { type, expand } of expanders) {
      let titles: string[] | null = null;
      try {
        titles = expand(name);
      } catch {
        titles = null;
      }
      if (!titles || titles.length === 0) continue;
      return titles.map((title) => {
        const hit = byTypeTitle.get(`${type}:${normalizeName(title)}`);
        return hit ? ref(hit) : { kind: "unresolved" as const, name: title };
      });
    }
    return [resolve(name)];
  }

  function resolve(name: string): LinkRef {
    let k = normalizeName(name);
    // `type:Name` prefix
    const colon = k.indexOf(":");
    if (colon > 0) {
      const typeId = typeByWord.get(k.slice(0, colon).trim());
      if (typeId) {
        const rest = k.slice(colon + 1).trim();
        const hit = byTypeTitle.get(`${typeId}:${rest}`) ?? byTypeAlias.get(`${typeId}:${rest}`);
        if (hit) return ref(hit);
        k = rest;
      }
    }
    if (k.includes("/")) {
      const byP = byPath.get(normalizeName(normalizeFolder(k)));
      if (byP) return ref(byP);
    }
    const t = byTitle.get(k);
    if (t) return ref(t);
    const a = byAlias.get(k);
    if (a) return ref(a);
    if (locked.names.has(k)) return { kind: "locked", name: name.trim() };
    return { kind: "unresolved", name: name.trim() };
  }

  return { defs, byId, targets, resolve, resolveAll, ref, titleOf };
}

function contributionOf(d: Document, t: Targets): Contribution {
  const def = t.defs.get(d.type);
  const resolved = writtenLinks(d).map((w) => ({ ...w, refs: t.resolveAll(w.link.name) }));
  const links = resolved.flatMap((w) => w.refs.map((r) => ({ link: w.link, ref: r })));
  // Resolved for the Document's own panel — a Version's snapshot still renders
  // its wikilinks — but nothing else, which is what others see.
  if (!originatesLinks(def)) return { links, backlinks: [], unresolved: [], tags: [] };
  const body = bodyRelations(d, resolved);
  return {
    links,
    backlinks: [...body.backlinks, ...linkingTextBacklinks(d, def, t), ...linkFieldBacklinks(d, def, t)],
    unresolved: body.unresolved,
    tags: d.tags ?? [],
  };
}

/** What a body's resolved wikilinks give others: a Backlink to each Document named (not itself), a Ghost for each name that is none. */
function bodyRelations(d: Document, resolved: { context: string; refs: LinkRef[] }[]): Pick<Contribution, "backlinks" | "unresolved"> {
  const backlinks: Contribution["backlinks"] = [];
  const unresolved = new Set<string>();
  for (const { context, refs } of resolved) {
    for (const r of refs) {
      if (r.kind === "locked") continue; // behind the gate: no backlink, no Ghost
      if (r.kind === "unresolved") unresolved.add(normalizeName(r.name));
      else if (r.id !== d.id) backlinks.push({ to: r.id, backlink: { sourceId: d.id, context } });
    }
  }
  return { backlinks, unresolved: [...unresolved] };
}

/** Linking text Fields (an Event's Notes): their wikilinks are Backlinks, and nothing more. */
function linkingTextBacklinks(d: Document, def: DocumentTypeDef | undefined, t: Targets): Contribution["backlinks"] {
  return (def?.linkingText ?? []).flatMap((key) => {
    const text = d[key];
    return typeof text === "string" ? textBacklinks(d.id, text, t) : [];
  });
}

/** A Backlink from `sourceId` to each Document a text's wikilinks name, but itself; an image embed names none. */
function textBacklinks(sourceId: string, text: string, t: Targets): Contribution["backlinks"] {
  const out: Contribution["backlinks"] = [];
  for (const link of extractLinks(text)) {
    if (isImageEmbed(link)) continue;
    const context = contextAround(text, link.from, link.to);
    for (const r of t.resolveAll(link.name)) {
      if (r.kind === "doc" && r.id !== sourceId) out.push({ to: r.id, backlink: { sourceId, context } });
    }
  }
  return out;
}

/** Link fields (ADR 0019): a stored id is a reference too — one or several (ADR 0052). */
function linkFieldBacklinks(d: Document, def: DocumentTypeDef | undefined, t: Targets): Contribution["backlinks"] {
  const out: Contribution["backlinks"] = [];
  for (const f of fieldsOfDocument(d, def)) {
    if (!isLinkKind(f.kind)) continue;
    for (const id of idsIn(d[f.key])) {
      if (id !== d.id && t.byId.has(id)) out.push({ to: id, backlink: { sourceId: d.id, context: "", field: f.key } });
    }
  }
  return out;
}

/** The ids a Link field holds: one (`link`) or several (`links`). */
function idsIn(v: unknown): string[] {
  if (typeof v === "string") return v ? [v] : [];
  return Array.isArray(v) ? v.filter((id): id is string => typeof id === "string") : [];
}

/** The index over `docs`, from their Targets and each one's Contribution: no body is read here. */
function assemble(docs: Document[], t: Targets, contributions: Map<string, Contribution>, via: ViaCache): LinkIndex {
  const linksFromMap = new Map<string, ResolvedLink[]>();
  const backlinks = new Map<string, Backlink[]>();
  const unresolved = new Map<string, string[]>();
  const tags = new Map<string, string[]>();
  const push = <V>(m: Map<string, V[]>, k: string, v: V) => {
    const list = m.get(k);
    if (list) list.push(v);
    else m.set(k, [v]);
  };
  for (const d of docs) {
    const c = contributions.get(d.id)!;
    linksFromMap.set(d.id, c.links);
    for (const b of c.backlinks) push(backlinks, b.to, b.backlink);
    for (const k of c.unresolved) push(unresolved, k, d.id);
    for (const tag of c.tags) push(tags, tag, d.id);
  }
  const { defs, byId, targets, titleOf, ref } = t;
  const hasMembers = declaresMembers(defs);

  return {
    docs,
    linkSources: docs.filter((d) => originatesLinks(defs.get(d.type))),
    byId,
    resolve: t.resolve,
    resolveAll: t.resolveAll,
    linksFrom: (id) => linksFromMap.get(id) ?? [],
    backlinksTo: (id) => backlinks.get(id) ?? [],
    reaches(id) {
      const direct = backlinks.get(id) ?? [];
      if (!hasMembers) return direct;
      via.map ??= viaMembers(docs, defs, byId, backlinks);
      const through = via.map.get(id);
      if (!through) return direct;
      const named = new Set(direct.map((b) => b.sourceId));
      return [...direct, ...through.filter((r) => !named.has(r.sourceId))];
    },
    membersOn(id, day) {
      const doc = byId.get(id);
      const members = doc && membersHook(defs.get(doc.type));
      return members ? membersOnDay(members(doc), day).filter((m) => m !== id) : [];
    },
    unresolved,
    tags,
    names: () => names(targets, "canonical"),
    mentionNames: () => names(targets.filter((d) => mentionable(defs.get(d.type))), "title"),
  };

  /** Title + alias entries; the completer shows the canonical (path) form, the mention scanner needs the bare title. */
  function names(of: Document[], show: "canonical" | "title"): LinkName[] {
    const out: LinkName[] = [];
    const titleCount = new Map<string, number>();
    for (const d of targets) {
      const k = normalizeName(titleOf(d));
      titleCount.set(k, (titleCount.get(k) ?? 0) + 1);
    }
    for (const d of of) {
      const def = defs.get(d.type);
      const title = titleOf(d);
      const ambiguous = (titleCount.get(normalizeName(title)) ?? 0) > 1;
      const canonical = ambiguous ? docPath({ folder: d.folder, title }) : title;
      const sub = typeof def?.linkable === "object" ? def.linkable.subtitle?.(d) : undefined;
      out.push({ name: show === "title" ? title : canonical, canonical, ref: ref(d.id), subtitle: sub ?? (d.folder || (def && singularOf(def))), type: d.type });
      for (const a of aliasesOf(d, def)) out.push({ name: a, canonical, ref: ref(d.id), subtitle: `→ ${title}`, type: d.type });
    }
    return out;
  }
}

/** The hook that says who a Document stands for on a day (ADR 0117), when its type declares one. */
function membersHook(def: DocumentTypeDef | undefined): MembersHook | undefined {
  const l = def?.linkable;
  return typeof l === "object" ? l.members : undefined;
}

type MembersHook = (doc: Document) => MemberSpan[];

/** Whether any type declares `linkable.members`: without one, nothing reaches a Document but its Backlinks. */
function declaresMembers(defs: Map<string, DocumentTypeDef>): boolean {
  for (const def of defs.values()) if (membersHook(def)) return true;
  return false;
}

/**
 * Who a source on `days` reaches through a Household's spans, each with the
 * days they were a member. A member with no bounds takes the source's days as
 * they are, unexpanded; a dateless source (no days) reaches only those.
 */
function reachedBy(days: DateStr[] | null | undefined, spans: readonly MemberSpan[]): Map<string, DateStr[] | undefined> {
  const reached = new Map<string, DateStr[] | undefined>();
  for (const span of spans) {
    const always = !span.since && !span.until;
    if (!days) {
      if (always) reached.set(span.id, undefined);
      continue;
    }
    const on = always ? days : days.filter((d) => spanCovers(span, d));
    if (!on.length) continue;
    const had = reached.get(span.id);
    reached.set(span.id, had ? [...new Set([...had, ...on])].sort() : on);
  }
  return reached;
}

/** Each source once, at its first Backlink: a Day naming the Household twice reaches its members once. */
function firstPerSource(backlinks: Backlink[]): Backlink[] {
  const seen = new Set<string>();
  return backlinks.filter((b) => !seen.has(b.sourceId) && !!seen.add(b.sourceId));
}

/** Add a reach for member `m`; through a second of their Households a source is still one reach, the first Household's, on every day either counts. */
function mergeReach(out: Map<string, Reach[]>, m: string, r: Reach): void {
  const list = out.get(m);
  const had = list?.find((x) => x.sourceId === r.sourceId);
  if (had) {
    if (r.days) had.days = [...new Set([...(had.days ?? []), ...r.days])].sort();
  } else if (list) list.push(r);
  else out.set(m, [r]);
}

/**
 * The reaches through membership (ADR 0117), by member id: for each Document
 * whose type declares `linkable.members`, each source linking to it reaches
 * whoever was a member on one of its days — or, for a source with no date of
 * its own, whoever is a member whatever the day. One reach per member and
 * source, through the first Household. Derived, never stored.
 */
function viaMembers(docs: Document[], defs: Map<string, DocumentTypeDef>, byId: Map<string, Document>, backlinks: Map<string, Backlink[]>): Map<string, Reach[]> {
  builds.via++;
  const out = new Map<string, Reach[]>();
  for (const household of docs) {
    const members = membersHook(defs.get(household.type));
    if (!members) continue;
    const sources = firstPerSource(backlinks.get(household.id) ?? []);
    if (!sources.length) continue;
    // Read once per Household, never itself.
    const spans = members(household).filter((s) => s.id !== household.id);
    for (const b of sources) {
      for (const [m, days] of reachedBy(sourceDays(byId.get(b.sourceId)), spans)) {
        if (m !== b.sourceId) mergeReach(out, m, { ...b, via: household.id, ...(days ? { days } : {}) });
      }
    }
  }
  return out;
}

/** The via-a-Household reaches, worked out when first asked and kept by a patch that changes nothing they read. */
interface ViaCache {
  map?: Map<string, Reach[]>;
}

/**
 * Whether a patch can change who a Household link reaches: a changed Document
 * is of a type with members, or linked to one before or after the change (its
 * days or its links may have moved).
 */
function touchesMembership(changed: Document[], prev: Built, contributions: Map<string, Contribution>): boolean {
  const { defs, byId } = prev.targets;
  const isHousehold = (id: string) => !!membersHook(defs.get(byId.get(id)?.type ?? ""));
  return changed.some(
    (d) =>
      !!membersHook(defs.get(d.type)) ||
      [prev.contributions.get(d.id), contributions.get(d.id)].some((c) => c?.backlinks.some((b) => isHousehold(b.to))),
  );
}

/**
 * Derive every link relation from the Documents (ADR 0018): wikilinks in
 * bodies and Link fields. Precedence (CONTEXT.md "Wikilink"): an exact
 * `Folder/Name` path → a unique title across linkable types (ties: the
 * shallowest path, then the first) → an alias → unresolved. `[[type:Name]]`
 * restricts to one type (id, label or plural, case-insensitive). Pure;
 * rebuild whenever Documents or types change (`linkIndexFor` patches instead
 * when it can).
 */
export function buildLinkIndex(docs: Document[], types: DocumentTypeDef[], locked: PrivateLockedRefs = NO_LOCKED): LinkIndex {
  return build(docs, types, locked).index;
}

interface Built {
  docs: Document[];
  types: DocumentTypeDef[];
  locked: PrivateLockedRefs;
  targets: Targets;
  contributions: Map<string, Contribution>;
  via: ViaCache;
  index: LinkIndex;
}

const builds = { full: 0, patched: 0, via: 0 };

/** How many times `linkIndexFor` built the index whole, how many it patched one, and how many times any index worked out its via-a-Household reaches: for tests and profiling. */
export function linkIndexBuilds(): { full: number; patched: number; via: number } {
  return { ...builds };
}

function build(docs: Document[], types: DocumentTypeDef[], locked: PrivateLockedRefs): Built {
  const targets = buildTargets(docs, types, locked);
  const contributions = new Map(docs.map((d) => [d.id, contributionOf(d, targets)]));
  const via: ViaCache = {};
  return { docs, types, locked, targets, contributions, via, index: assemble(docs, targets, contributions, via) };
}

/** Past this many changed Documents a patch saves nothing worth the bookkeeping: a whole build. */
const PATCH_LIMIT = 50;

/**
 * The index after `docs` replaced `prev.docs`, when only some Documents
 * changed and none in a way that moves a name (`targetKey`): the same
 * Documents, in the same order, the changed ones' bodies or fields edited.
 * Their contributions are worked out again and everyone else's reused, so
 * typing in a Note reads one body, not the vault's. Undefined when the change
 * is of another kind (a Document added, removed, renamed, retyped).
 */
function patch(prev: Built, docs: Document[]): Built | undefined {
  if (docs.length !== prev.docs.length) return undefined;
  const changed: { doc: Document; was: Document }[] = [];
  for (const [i, doc] of docs.entries()) {
    const was = prev.docs[i];
    if (!was || doc === was) continue;
    if (doc.id !== was.id) return undefined;
    changed.push({ doc, was });
    if (changed.length > PATCH_LIMIT) return undefined;
  }
  // The same Documents in a new array: the index stands.
  if (!changed.length) return { ...prev, docs };
  const { defs } = prev.targets;
  if (changed.some(({ doc, was }) => targetKey(doc, defs) !== targetKey(was, defs))) return undefined;
  const byId = new Map(prev.targets.byId);
  for (const { doc } of changed) byId.set(doc.id, doc);
  const targets: Targets = { ...prev.targets, byId, targets: docs.filter((d) => isLinkable(defs.get(d.type))) };
  const contributions = new Map(prev.contributions);
  for (const { doc } of changed) contributions.set(doc.id, contributionOf(doc, targets));
  const via: ViaCache = prev.via.map && !touchesMembership(changed.map((c) => c.doc), prev, contributions) ? prev.via : {};
  return { ...prev, docs, targets, contributions, via, index: assemble(docs, targets, contributions, via) };
}

/** Whether a type's Documents may be offered as Unlinked mentions (CONTEXT.md): linkable, and not opted out. */
export function mentionable(def: DocumentTypeDef | undefined): boolean {
  if (!isLinkable(def)) return false;
  const l = def!.linkable;
  return !(typeof l === "object" && l.mentions === false);
}

let last: Built | null = null;

/**
 * The index for one (docs, types, locked) triple — built once per change, however many components ask.
 * A change to a few Documents' bodies or fields patches the last index rather than building one (`patch`).
 */
export function linkIndexFor(docs: Document[], types: DocumentTypeDef[], locked: PrivateLockedRefs = NO_LOCKED): LinkIndex {
  if (last && last.docs === docs && last.types === types && last.locked === locked) return last.index;
  const patched = last && last.types === types && last.locked === locked ? patch(last, docs) : undefined;
  if (patched) builds.patched++;
  else builds.full++;
  last = patched ?? build(docs, types, locked);
  return last.index;
}

/**
 * React hook: whether `useLinkIndex` holds the store as it is now: the Documents and what Private locks have both been
 * read. Until then the index is empty, and no name in it can be told from one that does not exist.
 */
export function useLinkIndexFresh(): boolean {
  const docs = useAllDocumentsFresh();
  const locked = usePrivateLockedRefsFresh();
  return docs && locked;
}

/**
 * The live link index over every Document (ADR 0018), empty until `useLinkIndexFresh`. A React hook; every mount shares
 * one build per change, and the empty index is not that build: it would put out the one a page opening next can use.
 */
export function useLinkIndex(): LinkIndex {
  const docs = useAllDocuments();
  const types = useDocumentTypes();
  const locked = usePrivateLockedRefs();
  const fresh = useLinkIndexFresh();
  return useMemo(() => (fresh ? linkIndexFor(docs, types, locked) : buildLinkIndex([], types)), [fresh, docs, types, locked]);
}

/** Backlinks ("mentioned in") of one Document. A React hook. */
export function useBacklinks(docId: string | undefined): Backlink[] {
  const idx = useLinkIndex();
  return docId ? idx.backlinksTo(docId) : [];
}

export interface BacklinkRow extends Backlink {
  title: string;
  type: string;
  href: string;
}

/** Backlinks of one Document with the referrer's title and route resolved — for "Mentioned in" lists. A React hook. */
export function useBacklinkRows(docId: string | undefined): BacklinkRow[] {
  const idx = useLinkIndex();
  const types = useDocumentTypes();
  return useMemo(() => {
    if (!docId) return [];
    const defs = new Map(types.map((t) => [t.id, t]));
    return idx.backlinksTo(docId).map((b) => {
      const src = idx.byId.get(b.sourceId);
      const def = src ? defs.get(src.type) : undefined;
      return { ...b, title: src ? displayTitle(src, def) : "?", type: src?.type ?? "", href: src ? docHref(src, def) : "" };
    });
  }, [idx, types, docId]);
}
