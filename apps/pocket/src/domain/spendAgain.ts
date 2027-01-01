import type { DateStr } from "@lifeline/core";
import type { Allowance, Spend } from "./types";
import { allowanceRows, type AllowanceRow } from "./derive";

/**
 * Spend again (spec #949): what is spent most often, one tap to spend it
 * again. Labelled Spends grouped by their Allowance's name and their label,
 * ignoring case and spaces around them, across every period.
 */
export interface SpendAgainEntry {
  /** The group's key: Allowance name and label, folded. Stable while the group lives. */
  key: string;
  /** The label as last typed, trimmed. */
  label: string;
  /** The latest Spend's amount, cents: what a tap spends again. */
  amount: number;
  /** How many Spends the group holds. */
  times: number;
  /** The running Allowance of that name, which a tap spends from. */
  allowance: Allowance;
  /** What that Allowance has left now, cents, before spending again. */
  left: number;
}

const fold = (s: string) => s.trim().toLocaleLowerCase();

interface Group {
  key: string;
  latest: Spend;
  /** Its Allowance's name, folded. */
  name: string;
  times: number;
}

/**
 * Every Spend again entry, most repeated first, then most recent; the
 * caller shows as many as it has room for. An entry spends its latest amount
 * into the one running Allowance of its name: none running, or two sharing
 * the name, and it is left out rather than guessed; so it is when what is
 * left there can't cover that amount. Worked out when read.
 */
export function spendAgain(allowances: Allowance[], spends: Spend[], today: DateStr): SpendAgainEntry[] {
  // The running Allowance of each folded name, or null when two share it.
  const running = new Map<string, AllowanceRow | null>();
  for (const row of allowanceRows(allowances, spends, today)) {
    if (row.bucket !== "current") continue;
    const name = fold(row.allowance.name);
    running.set(name, running.has(name) ? null : row);
  }
  const byId = new Map(allowances.map((a) => [a.id, a]));
  const groups = new Map<string, Group>();
  for (const s of spends) {
    const label = s.label.trim();
    const of = byId.get(s.allowanceId);
    if (!label || !of) continue;
    const name = fold(of.name);
    const key = `${name}\n${fold(label)}`;
    const g = groups.get(key);
    if (!g) groups.set(key, { key, latest: s, name, times: 1 });
    else {
      g.times += 1;
      if (newer(s, g.latest)) g.latest = s;
    }
  }
  return [...groups.values()]
    .flatMap((g) => {
      const into = running.get(g.name);
      return into && into.left >= g.latest.amount ? [{ g, into }] : [];
    })
    .sort(({ g: a }, { g: b }) => b.times - a.times || (newer(a.latest, b.latest) ? -1 : newer(b.latest, a.latest) ? 1 : a.key.localeCompare(b.key)))
    .map(({ g, into }) => ({ key: g.key, label: g.latest.label.trim(), amount: g.latest.amount, times: g.times, allowance: into.allowance, left: into.left }));
}

function newer(a: Spend, b: Spend): boolean {
  return (a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)) > 0;
}
