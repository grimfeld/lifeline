import { useId, useState, type ComponentType, type ReactNode } from "react";
import { Link } from "react-router";
import { ChartLine, ChevronRight, HandCoins, Landmark, LayoutGrid, ListChecks, Plus, Repeat, Settings, Tag, Wallet } from "lucide-react";
import { Amount, Button, cn, Page, PageHeader } from "@lifeline/ui";
import { allCommands, screenRoute, screensOf, todayStr } from "@lifeline/core";
import { formatCents, useLedgerGlance, type LedgerGlance } from "@lifeline/app-ledger";
import { usePocketGlance } from "@lifeline/app-pocket";
import { usePricesGlance } from "@lifeline/app-prices";
import { lookUpFigure, type LookUpFigure } from "./lookUpFigure";

type Icon = ComponentType<{ className?: string }>;

/** One row of Look up: a place of Money's, one of its Apps' screens (and a tab of it), or Money's own page. */
export interface LookUpPlace {
  key: string;
  title: string;
  icon: Icon;
  /** An App screen's id… */
  screen?: string;
  /** …opened on this tab of it (`?tab=`). */
  tab?: string;
  /** Or Money's own page, relative to `/module/money`. */
  page?: string;
}

/**
 * Look up's places, in order (spec #947, ADR 0150): the places a phone reads
 * rather than acts in. Accounts, Recurring and Rules are tabs of Transactions,
 * opened directly.
 */
export const LOOK_UP_PLACES: LookUpPlace[] = [
  { key: "overview", title: "Overview", icon: LayoutGrid, page: "overview" },
  { key: "transactions", title: "Transactions", icon: Landmark, screen: "ledger.register" },
  { key: "pocket", title: "Pocket", icon: HandCoins, screen: "pocket.home" },
  { key: "accounts", title: "Accounts", icon: Wallet, screen: "ledger.register", tab: "accounts" },
  { key: "recurring", title: "Recurring", icon: Repeat, screen: "ledger.register", tab: "recurring" },
  { key: "rules", title: "Rules", icon: ListChecks, screen: "ledger.register", tab: "rules" },
  { key: "reports", title: "Reports", icon: ChartLine, screen: "ledger.reports" },
  { key: "prices", title: "Prices", icon: Tag, screen: "prices.home" },
];

/** A Look up row's address; undefined when its App is not registered, so the row is left out. */
export function lookUpHref(p: LookUpPlace): string | undefined {
  if (p.page !== undefined) return p.page ? `/module/money/${p.page}` : "/module/money";
  const s = screensOf().find((x) => x.id === p.screen);
  if (!s) return undefined;
  return p.tab ? `${screenRoute(s)}?tab=${p.tab}` : screenRoute(s);
}

/** A row's height: a thumb's 44 px in a narrow container, a desk row's otherwise. */
const rowClass = "hover:bg-accent focus-visible:ring-ring/50 flex min-h-9 items-center gap-2 rounded-md px-2 text-sm outline-none focus-visible:ring-[3px] cq-max-md:min-h-11";

/**
 * Money's Look up (spec #947): on a phone, the last of Money's tabs, and the
 * way to every place that isn't one. Net worth and Budget used on top, worked
 * out when read from the Ledger's own derivations; then each place to read,
 * each with one figure from its App's glance (`lookUpFigure`);
 * then Add transaction and Settings.
 */
export function MoneyLookUp() {
  const placesId = useId();
  const ledger = useLedgerGlance();
  const glance = { today: todayStr(), ledger, pocket: usePocketGlance(), prices: usePricesGlance() };
  return (
    <Page>
      <PageHeader title="Look up" />
      <LookUpFigures ledger={ledger} />
      <nav aria-labelledby={placesId} className="min-w-0">
        <h2 id={placesId} className="sr-only">
          Places
        </h2>
        <ul data-look-up-places className="flex min-w-0 flex-col gap-0.5">
          {LOOK_UP_PLACES.flatMap((p) => {
            const href = lookUpHref(p);
            return href ? [{ ...p, href }] : [];
          }).map(({ key, title, href, icon: Icon }) => (
            <li key={key} className="min-w-0">
              <Link to={href} className={rowClass}>
                <Icon className="size-4 shrink-0" />
                <span data-look-up-title className="min-w-0 flex-1">
                  {title}
                </span>
                <RowFigure figure={lookUpFigure(key, glance)} />
                <ChevronRight className="text-muted-foreground size-4 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <LookUpFoot />
    </Page>
  );
}

/** Net worth (none with no open Account yet) and Budget used (what was spent, with no Targets). */
function LookUpFigures({ ledger: { netWorth, budget } }: { ledger: LedgerGlance }) {
  return (
    <dl data-look-up-figures className="grid min-w-0 gap-2 cq-sm:grid-cols-2">
      {netWorth !== undefined && (
        <Figure label="Net worth">
          <Amount className={cn(netWorth < 0 && "text-destructive")}>{formatCents(netWorth)}</Amount>
        </Figure>
      )}
      <Figure label="Budget used">
        {budget.target > 0 ? (
          <>
            <Amount className={cn(budget.spent > budget.target && "text-destructive")}>{formatCents(budget.spent)}</Amount>{" "}
            <span className="text-muted-foreground text-sm font-normal">of <Amount>{formatCents(budget.target)}</Amount></span>
          </>
        ) : (
          <>
            <Amount>{formatCents(budget.spent)}</Amount> <span className="text-muted-foreground text-sm font-normal">spent</span>
          </>
        )}
      </Figure>
    </dl>
  );
}

/** A row's figure, after its name: it never wraps or gets cut (ADR 0065); the name gives way instead. */
function RowFigure({ figure }: { figure: LookUpFigure | undefined }) {
  if (!figure) return null;
  return (
    <span
      data-look-up-figure
      className={cn("shrink-0 whitespace-nowrap tabular-nums", figure.tone === "muted" && "text-muted-foreground", figure.tone === "destructive" && "text-destructive")}
    >
      {figure.amount && <Amount>{figure.amount}</Amount>}
      {figure.amount ? ` ${figure.text}` : figure.text}
    </span>
  );
}

/** One figure: its name over its amount, which never wraps or gets cut (ADR 0065); a long one wraps between its words. */
function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-0.5 rounded-lg border px-3 py-2">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums [&>span]:whitespace-nowrap">{children}</dd>
    </div>
  );
}

/** Add transaction (today's form: the Ledger's own Command's dialog) and Settings, at the bottom. */
function LookUpFoot() {
  const [adding, setAdding] = useState(false);
  const add = allCommands().find((c) => c.id === "ledger.add");
  const AddDialog = add?.dialog;
  return (
    <div data-look-up-foot className="flex min-w-0 flex-col gap-2 border-t pt-4">
      {AddDialog && (
        <>
          <Button size="touch" onClick={() => setAdding(true)}>
            <Plus /> Add transaction
          </Button>
          {adding && <AddDialog open onOpenChange={(o) => !o && setAdding(false)} />}
        </>
      )}
      <Link to="/module/money/settings" className={rowClass}>
        <Settings className="size-4 shrink-0" />
        <span className="min-w-0 flex-1">Settings</span>
        <ChevronRight className="text-muted-foreground size-4 shrink-0" />
      </Link>
    </div>
  );
}
