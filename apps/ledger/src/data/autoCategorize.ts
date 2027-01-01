import type { Sweep } from "../domain/categorize";
import { categorizeTransaction } from "./repo";

/** What a sweep did, said the same way wherever it was started. */
export interface Swept {
  text: string;
  tone: "success" | "info" | "error";
  /** The Transactions it filed, those before a stop included. */
  filed: string[];
}

/** File what `sweepOf` chose, one at a time, and say what happened; a refused save stops it. */
export async function autoCategorize({ filings, vetoed, total }: Sweep): Promise<Swept> {
  const filed: string[] = [];
  try {
    for (const f of filings) {
      await categorizeTransaction(f.id, f.categoryId);
      filed.push(f.id);
    }
  } catch (e) {
    return { text: `Auto-categorize stopped after ${filed.length} of ${total}: ${e instanceof Error ? e.message : String(e)}`, tone: "error", filed };
  }
  const n = filed.length;
  if (n === 0) return { text: `Nothing to go on for these payees${vetoed > 0 ? `, and ${vetoed} are never auto-categorized` : " — categorize a few by hand first"}`, tone: "info", filed };
  const left = vetoed > 0 ? ` — ${vetoed} left alone by a never rule` : n < total ? " — the rest need a hand" : "";
  return { text: `Categorized ${n} of ${total}${left}`, tone: "success", filed };
}
