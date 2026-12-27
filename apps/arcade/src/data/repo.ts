import { useMemo } from "react";
import { documentsOf, getDocument, newId, normalizeTags, patchDocument, putDocument, removeDocument, removeDocumentsWhere, todayStr, useLiveQuery, type DateStr } from "@lifeline/core";
import { correctStoredWorkDay, correctStoredWorkDays, type WorkDayChanges, type WorkDay } from "@lifeline/parts";
import { SETTINGS_TYPE, WORK_TYPE_IDS, type Acquisition, type Work, type LookupSettings } from "../domain/types";
import type { WorkTypeId } from "../domain/workTypes";
import type { Patch } from "../domain/rules";

/**
 * PocketBase stores absent text/number fields as ""/0 and hands them back
 * that way, so every read re-establishes the domain's defaults.
 */
export function normalize(m: Work): Work {
  return {
    ...m,
    creator: m.creator ?? "",
    externalKey: m.externalKey ?? "",
    coverUrl: m.coverUrl ?? "",
    size: m.size || 0,
    year: m.year || 0,
    reason: m.reason ?? "",
    acquiredOn: m.acquiredOn ?? "",
    startedOn: m.startedOn ?? "",
    finishedOn: m.finishedOn ?? "",
    tags: m.tags ?? [],
  };
}

/** Every media item, across all six medium types (one query per type, flattened). */
export function useWorks(): Work[] {
  const rows = useLiveQuery(
    async () => (await Promise.all(WORK_TYPE_IDS.map((t) => documentsOf<Work>(t)))).flat(),
    [],
    [] as Work[],
  );
  return useMemo(() => rows.map(normalize), [rows]);
}

/** Every work, read once — what headless Commands match titles against. */
export async function allWorks(): Promise<Work[]> {
  return (await Promise.all(WORK_TYPE_IDS.map((t) => documentsOf<Work>(t)))).flat().map(normalize);
}

export async function addWork(input: {
  medium: WorkTypeId;
  title: string;
  creator?: string;
  externalKey?: string;
  coverUrl?: string;
  size?: number;
  year?: number;
  acquisition: Acquisition;
  reason: string;
  tags?: string[];
}): Promise<string> {
  const today = todayStr();
  const row = await putDocument<Work>({
    type: input.medium,
    title: input.title.trim(),
    creator: input.creator?.trim() ?? "",
    externalKey: input.externalKey ?? "",
    coverUrl: input.coverUrl ?? "",
    size: input.size || 0,
    year: input.year || 0,
    acquisition: input.acquisition,
    engagement: "UNSTARTED",
    reason: input.reason.trim(),
    addedOn: today,
    acquiredOn: input.acquisition === "OWNED" || input.acquisition === "BORROWED" ? today : "",
    startedOn: "",
    finishedOn: "",
    tags: normalizeTags(input.tags),
  });
  return row.id;
}

/** Apply a transition patch (or an edit) to an item. */
export async function patchWork(item: Work, patch: Patch): Promise<void> {
  // Only the patched fields, onto the stored row: writing the whole of a copy
  // read earlier reverts whatever changed since ("Enrich all" undoing a rating).
  await patchDocument(item.id, Array.isArray(patch.tags) ? { ...patch, tags: normalizeTags(patch.tags) } : patch);
}

/** The Arcade's operation for correcting a day (ADR 0142), for the Work page and the Peek: the Parts kit's, on the work as stored. */
export const correctDay = (item: Work, field: WorkDay, day: DateStr): Promise<void> => correctStoredWorkDay(item.id, normalize, field, day);

/** The same operation for several days at once (a Command's call): judged together, after `check` on the work as stored; a refusal writes nothing. */
export const correctDays = (item: Work, changes: WorkDayChanges, check?: (work: Work) => void): Promise<void> => correctStoredWorkDays(item.id, normalize, changes, check);

/** The Notes App's Quote type (ADR 0070): a passage that cannot outlive its Source — here, the Work. */
const QUOTE = "quote";

/**
 * The Work types' cascade (ADR 0045), run by every delete — this App's,
 * the Vault's, a Base's: the Work's Quotes go with it.
 */
export async function cascadeWorkDelete(id: string): Promise<void> {
  await removeDocumentsWhere(QUOTE, (q) => (q as { source?: string }).source === id);
}

/** Delete a game; its type's cascade takes its Quotes. */
export async function deleteWork(id: string): Promise<void> {
  await removeDocument(id);
}

/** Existing item with the same external identity, if any ("do I already own this?"). */
export function findByExternalKey(items: Work[], key: string): Work | undefined {
  return key ? items.find((m) => m.externalKey === key) : undefined;
}

/**
 * The Work a quick add would twin: the same outside identity, else the same
 * title in the same medium — unless both carry keys and they differ (two
 * films called "Dune" are two films).
 */
export function findTwin(items: Work[], input: { medium: WorkTypeId; title: string; externalKey?: string }): Work | undefined {
  const key = input.externalKey ?? "";
  const title = input.title.trim().toLowerCase();
  return findByExternalKey(items, key) ?? items.find((w) => w.type === input.medium && w.title.trim().toLowerCase() === title && (!key || !w.externalKey));
}

/**
 * Quick add (ADR 0006 amendment): title, optional creator, medium — straight
 * onto the To… shelf, nothing else asked. Optional lookup hit attaches
 * cover/year/external key. Returns the new id (for Undo), or the twin it
 * found instead — then nothing was added.
 */
export async function quickAddWork(input: { medium: WorkTypeId; title: string; creator?: string; hit?: { externalKey: string; coverUrl: string; year: number; size: number; creator: string } }): Promise<{ id: string; twin?: Work }> {
  // Already yours: nothing is created (no Work, no Author) — the caller says so.
  const twin = findTwin(await allWorks(), { medium: input.medium, title: input.title, externalKey: input.hit?.externalKey });
  if (twin) return { id: twin.id, twin };
  const id = await addWork({
    medium: input.medium,
    title: input.title,
    creator: input.creator || input.hit?.creator || "",
    externalKey: input.hit?.externalKey ?? "",
    coverUrl: input.hit?.coverUrl ?? "",
    year: input.hit?.year ?? 0,
    size: input.hit?.size ?? 0,
    acquisition: "WANTED",
    reason: "",
  });
  return { id };
}

/** Parse "Title — Creator" / "Title - Creator" / "Title by Creator" typed in a quick-add box. */
export function parseQuickTitle(raw: string): { title: string; creator: string } {
  const t = raw.trim();
  const m = /^(.*?)\s+(?:—|–|-|by)\s+(.+)$/.exec(t);
  const [, title = "", creator = ""] = m ?? [];
  if (title.trim() && creator.trim()) return { title: title.trim(), creator: creator.trim() };
  return { title: t, creator: "" };
}

/* ---------- Lookup settings (one internal Document, found by type — ADR 0039) ---------- */

const EMPTY_SETTINGS: LookupSettings = {
  id: "", type: SETTINGS_TYPE, title: "Arcade lookup settings", tags: [], folder: "", createdAt: "",
  rawgKey: "", updatedAt: "", deleted: 0,
};

function normalizeSettings(s: Partial<LookupSettings> | undefined): LookupSettings {
  return { ...EMPTY_SETTINGS, ...(s ?? {}), rawgKey: s?.rawgKey ?? "" };
}

/** The one settings Document of this type, if saved. */
async function settingsRow(): Promise<LookupSettings | undefined> {
  return (await documentsOf<LookupSettings>(SETTINGS_TYPE))[0];
}

/**
 * One-time seed from the retired Media App's `media_settings` record
 * (ADR 0024): copy this App's keys the first time it finds none of its own.
 */
let seeded = false;
async function seedFromMediaSettings(): Promise<void> {
  if (seeded) return;
  seeded = true;
  if (await settingsRow()) return;
  const old = await getDocument<{ rawgKey?: string; type?: string } & LookupSettings>("default");
  const legacy = old?.type === "media_settings" ? old : undefined;
  if (!legacy?.rawgKey) return;
  await putDocument<LookupSettings>({ ...EMPTY_SETTINGS, id: newId(), rawgKey: legacy.rawgKey ?? "" });
}

/** The lookup settings record (empty keys until saved). */
export function useLookupSettings(): LookupSettings {
  const row = useLiveQuery(async () => {
    await seedFromMediaSettings();
    return settingsRow();
  }, [], undefined as LookupSettings | undefined);
  // Stable identity between live-query results: effects depend on it.
  return useMemo(() => normalizeSettings(row), [row]);
}

export async function saveLookupSettings(patch: Partial<Omit<LookupSettings, "id" | "updatedAt" | "deleted">>): Promise<void> {
  const cur = normalizeSettings(await settingsRow());
  const trimmed = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
  await putDocument<LookupSettings>({ ...cur, ...trimmed, id: cur.id || newId(), type: SETTINGS_TYPE });
}
