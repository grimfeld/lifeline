import { budgetRows, isUncategorized, monthOf } from "./derive";
import { matchRule, suggestCategory, type PayeeCategory } from "./suggest";
import type { Allocation, CategorizeRule, LedgerCategory, Transaction } from "./types";

/**
 * Categorize (spec #950): the uncategorized Transactions one at a time,
 * newest first. What waits is read off the ledger (`isUncategorized`); the
 * only thing the screen keeps is what this visit did to the order, below.
 * Pure, so the next Transaction after a pick, a Skip or an Undo is decided
 * here and tested without a store.
 */
export interface CategorizeState {
  /** Skipped this visit, in the order skipped: they wait behind the rest, and come round again once those are done. */
  skipped: string[];
  /**
   * Picked this visit: left out of what waits even before the store says
   * so, as the write lands a moment after the pick. An Undo takes one back.
   */
  picked: string[];
  /** The one shown ahead of the queue while it still waits: an undone one, or one chosen by hand. */
  shown?: string;
}

/** A visit's start: nothing skipped, nothing picked. */
export const FRESH: CategorizeState = { skipped: [], picked: [] };

const newestFirst = (a: Transaction, b: Transaction) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

/**
 * What waits, in the order it comes: the one shown by hand or by an Undo,
 * then the uncategorized newest first, then the skipped in the order they
 * were skipped. Skipped ones still wait (they count).
 */
export function waitingOf(transactions: Transaction[], state: CategorizeState): Transaction[] {
  const picked = new Set(state.picked);
  const open = transactions.filter((t) => isUncategorized(t) && !picked.has(t.id)).sort(newestFirst);
  const skipRank = new Map(state.skipped.map((id, i) => [id, i]));
  const fresh = open.filter((t) => !skipRank.has(t.id));
  const skipped = open.filter((t) => skipRank.has(t.id)).sort((a, b) => skipRank.get(a.id)! - skipRank.get(b.id)!);
  const queue = [...fresh, ...skipped];
  const shown = queue.find((t) => t.id === state.shown);
  return shown ? [shown, ...queue.filter((t) => t !== shown)] : queue;
}

/** The Transaction shown now: the first that waits; undefined when nothing does. */
export function shownOf(transactions: Transaction[], state: CategorizeState): Transaction | undefined {
  return waitingOf(transactions, state)[0];
}

/** After a pick: that one is done (and no longer skipped), the next comes. */
export function afterPick(state: CategorizeState, id: string): CategorizeState {
  return { skipped: state.skipped.filter((s) => s !== id), picked: [...state.picked.filter((p) => p !== id), id] };
}

/** After a Skip: that one waits behind the rest (behind the other skipped ones too), the next comes. */
export function afterSkip(state: CategorizeState, id: string): CategorizeState {
  return { skipped: [...state.skipped.filter((s) => s !== id), id], picked: state.picked };
}

/** After an Undo: that one waits again, and is shown before the rest. */
export function afterUndo(state: CategorizeState, id: string): CategorizeState {
  return { ...state, picked: state.picked.filter((p) => p !== id), shown: id };
}

/** Show this one now, while it waits (the desk's list of waiting Transactions, #975). */
export function showing(state: CategorizeState, id: string): CategorizeState {
  return { ...state, shown: id };
}

/**
 * What each expense Category would have left, in the month the Transaction
 * belongs to, were it filed there: the Budget's available for that month
 * (a Target less what was spent, or a pot's balance) less this Transaction.
 * Null for a Category with no Target and no pot: nothing to be left of.
 * Income has no figure (the map has no entry).
 */
export function leftAfter(categories: LedgerCategory[], allocations: Allocation[], transactions: Transaction[], t: Transaction): Map<string, number | null> {
  if (t.kind !== "expense") return new Map();
  const rows = budgetRows(categories, allocations, transactions.filter((x) => x.id !== t.id), monthOf(t.date));
  return new Map(rows.map((r) => [r.category.id, r.available === null ? null : r.available - t.amount]));
}

/** The Categories a Transaction can be filed under: its kind's, by group then name (as the Budget reads), the suggested one first. */
export function choicesFor(categories: LedgerCategory[], t: Transaction, suggested: string | undefined): LedgerCategory[] {
  const own = categories.filter((c) => c.kind === t.kind).sort((a, b) => a.group.localeCompare(b.group) || a.title.localeCompare(b.title));
  const first = own.find((c) => c.id === suggested);
  return first ? [first, ...own.filter((c) => c !== first)] : own;
}

/** Why a Category is suggested, or that the payee is set to never. */
export type CategorizeSuggestion = { categoryId: string; why: "rule"; rule: CategorizeRule } | { categoryId: string; why: "history" } | { why: "never"; rule: CategorizeRule };

/**
 * The suggestion for one Transaction, decided exactly as the Auto-categorize
 * sweep and the import preview decide it (`suggestCategory`, ADR 0040), with
 * the reason: the Categorize rule that answered, history, or the never rule
 * that silences the payee. Null when neither rules nor history say anything.
 */
export function suggestionFor(t: Transaction, index: PayeeCategory[], rules: CategorizeRule[]): CategorizeSuggestion | null {
  if (t.kind !== "expense" && t.kind !== "income") return null;
  const rule = matchRule(t.payee, t.kind, rules);
  if (rule?.never) return { why: "never", rule };
  const s = suggestCategory(t.payee, t.kind, index, rules);
  if (!s) return null;
  return s.confidence === "rule" && rule ? { categoryId: s.categoryId, why: "rule", rule } : { categoryId: s.categoryId, why: "history" };
}

/** What one Auto-categorize sweep would do to an inbox. */
export interface Sweep {
  filings: { id: string; categoryId: string }[];
  /** Left alone by a never rule. */
  vetoed: number;
  /** How many the sweep looked at. */
  total: number;
}

/**
 * The Auto-categorize sweep's choices over the uncategorized (ADR 0040):
 * what rules and history know is filed, never-ruled payees are left alone.
 * The button's count and the filing both read this, so they can't disagree.
 */
export function sweepOf(inbox: Transaction[], index: PayeeCategory[], rules: CategorizeRule[]): Sweep {
  const sweep: Sweep = { filings: [], vetoed: 0, total: inbox.length };
  for (const t of inbox) {
    const s = suggestionFor(t, index, rules);
    if (s?.why === "never") sweep.vetoed++;
    else if (s) sweep.filings.push({ id: t.id, categoryId: s.categoryId });
  }
  return sweep;
}
