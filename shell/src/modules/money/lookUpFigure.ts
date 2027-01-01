import type { DateStr } from "@lifeline/core";
import { describeDueDay, formatCents, type LedgerGlance } from "@lifeline/app-ledger";
import type { PocketGlance } from "@lifeline/app-pocket";
import type { PricesGlance } from "@lifeline/app-prices";

/** What Look up's figures are read from: each App's own glance (ADR 0100), and today. */
export interface LookUpGlance {
  today: DateStr;
  ledger: LedgerGlance;
  pocket: PocketGlance;
  prices: PricesGlance;
}

/** One row's figure: a few words that never wrap; `muted` when it says there is nothing, `destructive` when it needs you. */
export interface LookUpFigure {
  /** The amount it opens with, if it is about money, drawn in the amounts' face; `text` follows it. */
  amount?: string;
  text: string;
  tone?: "muted" | "destructive";
}

const none = (text: string): LookUpFigure => ({ text, tone: "muted" });
const count = (n: number): LookUpFigure => (n > 0 ? { text: String(n) } : none("None yet"));

function monthName(today: DateStr): string {
  const [y = 0, m = 1] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, { month: "long", timeZone: "UTC" });
}

/**
 * The one figure beside a Look up row (spec #947), worked out when read. A row
 * with nothing to say says so in a few words, never with a zero amount; a place
 * it knows nothing of has no figure.
 */
export function lookUpFigure(key: string, { today, ledger, pocket, prices }: LookUpGlance): LookUpFigure | undefined {
  switch (key) {
    case "overview":
      return { text: monthName(today) };
    case "transactions": {
      const { count: all, uncategorized } = ledger.transactions;
      return uncategorized > 0 ? { text: `${uncategorized} uncategorized` } : count(all);
    }
    case "pocket":
      if (pocket.left === undefined) return none("None running");
      return pocket.left < 0 ? { amount: formatCents(pocket.left), text: "left", tone: "destructive" } : { amount: formatCents(pocket.left), text: "left" };
    case "accounts":
      return count(ledger.accounts);
    case "recurring":
      if (!ledger.nextDue) return none("Nothing due");
      return ledger.nextDue < today ? { text: `Due ${describeDueDay(ledger.nextDue, today)}`, tone: "destructive" } : { text: `Due ${describeDueDay(ledger.nextDue, today)}` };
    case "rules":
      return count(ledger.rules);
    case "reports":
      return ledger.spent > 0 ? { amount: formatCents(ledger.spent), text: "spent" } : none("Nothing spent");
    case "prices":
      return count(prices.products);
    default:
      return undefined;
  }
}
