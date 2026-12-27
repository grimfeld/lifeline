import { documentsOf, documentsWhere, editQueue, getDocument, normalizeTags, patchDocument, putDocument, removeDocument, useLiveQuery } from "@lifeline/core";
import { refuseDayToCome } from "@lifeline/parts";
import { cleanItemList, dayAmount, dayKey, formatValue, isMet, noonOf, normalizeItem, quotaOf } from "../domain/aggregate";
import { STAT, STAT_ENTRY, type ColorSlot, type Entry, type Stat, type StatKind } from "../domain/types";

/**
 * PocketBase stores an absent text/number as "" / 0; re-establish the domain's
 * defaults on read. A Quota the App gives no meaning (another kind's, or not
 * above zero, written by a Base cell or the connector) reads as none.
 */
function normalizeStat(s: Stat): Stat {
  return { ...s, unit: s.unit ?? "", defaultIncrement: s.defaultIncrement || 0, quota: quotaOf(s), universeSize: s.universeSize || 0, items: Array.isArray(s.items) ? s.items : [], tags: s.tags ?? [] };
}
function normalizeEntry(e: Entry): Entry {
  return { ...e, item: e.item ?? "", tags: e.tags ?? [] };
}

/** Stats in creation order (notch: no manual reorder, no archive). */
export function useStats(): Stat[] {
  return useLiveQuery(
    async () =>
      (await documentsOf<Stat>(STAT))
        .map(normalizeStat)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.updatedAt.localeCompare(b.updatedAt)),
    [],
    [] as Stat[],
  );
}

export async function allStats(): Promise<Stat[]> {
  return (await documentsOf<Stat>(STAT)).map(normalizeStat);
}

/** All entries, all-time: streaks and distinct counts need history, and personal scale is small. */
export function useEntries(): Entry[] {
  return useLiveQuery(
    async () => (await documentsOf<Entry>(STAT_ENTRY)).map(normalizeEntry),
    [],
    [] as Entry[],
  );
}

export function useStat(id: string | undefined): Stat | undefined {
  return useLiveQuery(
    async () => {
      if (!id) return undefined;
      const s = await getDocument<Stat>(id);
      return s && s.type === STAT ? normalizeStat(s) : undefined;
    },
    [id],
    undefined,
  );
}

export function useStatEntries(statId: string | undefined): Entry[] {
  return useLiveQuery(
    async () =>
      statId ? (await documentsWhere<Entry>(STAT_ENTRY, "statId", statId)).map(normalizeEntry) : [],
    [statId],
    [] as Entry[],
  );
}

export function entriesByStat(entries: Entry[]): Map<string, Entry[]> {
  const m = new Map<string, Entry[]>();
  for (const e of entries) {
    const arr = m.get(e.statId);
    if (arr) arr.push(e);
    else m.set(e.statId, [e]);
  }
  return m;
}

export interface StatInput {
  title: string;
  kind: StatKind;
  unit: string;
  color: ColorSlot;
  defaultIncrement: number;
  /** additive only: the Daily quota; 0 or below = none. */
  quota: number;
  universeSize: number;
  items: string[];
  tags: string[];
}

/** Fields irrelevant to the kind are zeroed so they can't leak meaning. */
function scrub(input: StatInput): StatInput {
  const k = input.kind;
  return {
    ...input,
    unit: k === "additive" || k === "measurement" ? input.unit.trim() : "",
    defaultIncrement: k === "additive" ? input.defaultIncrement || 0 : 0,
    quota: quotaOf({ kind: k, quota: input.quota }),
    universeSize: k === "collection" ? input.universeSize || 0 : 0,
    items: k === "collection" ? cleanItemList(input.items) : [],
    tags: normalizeTags(input.tags),
  };
}

export async function addStat(input: StatInput): Promise<string> {
  const row = await putDocument<Stat>({ type: STAT, ...scrub(input) });
  return row.id;
}

/** Kind is fixed after creation — the input's kind is ignored in favour of the stored one. */
export async function updateStat(stat: Stat, input: Omit<StatInput, "kind">): Promise<void> {
  await putDocument<Stat>({ ...stat, ...scrub({ ...input, kind: stat.kind }) });
}

/** Deleting a stat deletes every entry with it. */
export async function deleteStat(statId: string): Promise<void> {
  const entries = await documentsWhere<Entry>(STAT_ENTRY, "statId", statId);
  for (const e of entries) await removeDocument(e.id);
  await removeDocument(statId);
}

export async function addEntry(input: { statId: string; value: number; ts: string; item?: string }): Promise<void> {
  await putDocument<Entry>({
    type: STAT_ENTRY,
    statId: input.statId,
    value: input.value,
    item: input.item?.trim() ?? "",
    ts: input.ts,
  });
}

const oneLog = editQueue();

/**
 * Log an amount from the quick-log button or the Log dialog. Resolves to the
 * message to confirm it with when this Entry takes today from below the Daily
 * quota to it or past it (ADR 0139), else null: the caller keeps its own. Today
 * is judged from the stored Entries, one log after another, so two quick taps
 * announce it once.
 */
export function logAmount(stat: Stat, value: number, ts: string): Promise<string | null> {
  return oneLog(async () => {
    if (!(stat.quota > 0)) {
      await addEntry({ statId: stat.id, value, ts });
      return null;
    }
    const today = dayKey(new Date());
    const before = await documentsWhere<Entry>(STAT_ENTRY, "statId", stat.id);
    await addEntry({ statId: stat.id, value, ts });
    const after = dayAmount([...before, { ts, value }], today);
    if (isMet(dayAmount(before, today), stat.quota) || !isMet(after, stat.quota)) return null;
    return `${stat.title}: daily quota met, ${formatValue(after)} / ${formatValue(stat.quota)}`;
  });
}

/**
 * Correct when an Entry happened (ADR 0142), from its Stat's page; `ts` is an
 * ISO instant. Refuses (throws, the stored moment staying) a time later than
 * now; a yes/no Entry is a day, kept at noon as when logged, so only a day
 * after today is refused. The plain "When" Field is not guarded: the connector
 * still writes it.
 */
export async function changeEntryWhen(entryId: string, ts: string): Promise<void> {
  const entry = await getDocument<Entry>(entryId);
  if (!entry || entry.type !== STAT_ENTRY) throw new Error("That entry is gone");
  const when = new Date(ts);
  if (Number.isNaN(when.getTime())) throw new Error("Pick a day");
  const yesNo = (await getDocument<Stat>(entry.statId))?.kind === "boolean";
  // Judged and written in the Document's patch queue: only `ts` changes, over the Entry as stored then.
  await patchDocument(entryId, () => {
    refuseDayToCome(dayKey(when));
    if (!yesNo && when.getTime() > Date.now()) throw new Error("A time still to come can't be picked.");
    return { ts: yesNo ? noonOf(dayKey(when)) : when.toISOString() };
  });
}

export async function deleteEntry(id: string): Promise<void> {
  await removeDocument(id);
}

/** Untick a Collection item: every entry of it goes (duplicates included), the preset list is untouched. */
export async function uncollectItem(statId: string, item: string): Promise<void> {
  const key = normalizeItem(item);
  const entries = await documentsWhere<Entry>(STAT_ENTRY, "statId", statId);
  for (const e of entries) if (e.item && normalizeItem(e.item) === key) await removeDocument(e.id);
}

const inTurn = editQueue();

/**
 * Change some of a Stat's Fields (its Peek, ADR 0085): over the Stat as it is
 * stored at that moment, one edit after another, so two edits landing together
 * — a Peek closed with two fields typed in — never write back each other's
 * old value. Goes through `updateStat`, so the Kind stays fixed and the rest is
 * scrubbed for it.
 */
export function editStat(id: string, patch: Partial<Omit<StatInput, "kind" | "title" | "tags">>): Promise<void> {
  return inTurn(async () => {
    const row = await getDocument<Stat>(id);
    if (!row || row.type !== STAT) return;
    const s = normalizeStat(row);
    await updateStat(s, { title: s.title, unit: s.unit, color: s.color, defaultIncrement: s.defaultIncrement, quota: s.quota, universeSize: s.universeSize, items: s.items, tags: s.tags ?? [], ...patch });
  });
}
