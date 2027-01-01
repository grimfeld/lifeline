import { useMemo, useRef } from "react";
import { todayStr } from "@lifeline/core";
import { toast } from "@lifeline/ui";
import { renewable } from "./domain/derive";
import { spanOf } from "./domain/period";
import type { Allowance } from "./domain/types";
import { allAllowances, renewAllowance, useAllowances } from "./data/repo";

/**
 * Renewing (ADR 0081), for Pocket's own page and Money's Spend (spec #949;
 * ADR 0100: the shell reads Pocket, no App imports another): the ended
 * Allowances that can be renewed, most recently ended first, and the
 * renewing of one or of all. Each says its result in a toast, and resolves to
 * the ids of the Allowances it made.
 */
export function useRenewals() {
  const allowances = useAllowances();
  const today = todayStr();
  const ended = useMemo(() => renewable(allowances, today).sort((a, b) => spanOf(b).to.localeCompare(spanOf(a).to) || a.name.localeCompare(b.name)), [allowances, today]);
  // A second press while the first is being saved does nothing.
  const busy = useRef(false);

  /** Renews each against the Allowances as they are stored now, so one renewed a moment ago is never renewed twice. */
  async function run(which: Allowance[]): Promise<string[]> {
    if (busy.current) return [];
    busy.current = true;
    const made: string[] = [];
    try {
      const stored = await allAllowances();
      for (const a of which) {
        try {
          made.push(await renewAllowance(a, stored));
        } catch (err) {
          toast.error((err as Error).message);
        }
      }
    } finally {
      busy.current = false;
    }
    return made;
  }

  async function renew(a: Allowance): Promise<string | undefined> {
    const [id] = await run([a]);
    if (id) toast.success(`${a.name} renewed`);
    return id;
  }

  async function renewAll(): Promise<string[]> {
    const made = await run(ended);
    if (made.length > 0) toast.success(`Renewed ${made.length} allowance${made.length === 1 ? "" : "s"}`);
    return made;
  }

  return { ended, renew, renewAll };
}
