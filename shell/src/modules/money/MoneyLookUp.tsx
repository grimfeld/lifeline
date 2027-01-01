import { useId, useState, type ComponentType } from "react";
import { Link } from "react-router";
import { ChartLine, ChevronRight, HandCoins, Landmark, LayoutGrid, ListChecks, Plus, Repeat, Settings, Tag, Wallet } from "lucide-react";
import { Amount, Button, cn, Page, PageHeader } from "@lifeline/ui";
import { allCommands, screenRoute, screensOf, todayStr } from "@lifeline/core";
import { ImportStatementButton, useLedgerGlance } from "@lifeline/app-ledger";
import { usePocketGlance } from "@lifeline/app-pocket";
import { usePricesGlance } from "@lifeline/app-prices";
import { lookUpFigure, type LookUpFigure } from "./lookUpFigure";
import { MoneyFigures } from "./MoneyFigures";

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
const rowClass = "hover:bg-accent focus-visible:ring-ring/(--focus-share) flex min-h-9 items-center gap-2 rounded-md px-2 text-sm outline-none focus-visible:ring-[3px] cq-max-md:min-h-11";

/**
 * Money's Look up (spec #947): on a phone, the last of Money's tabs, and the
 * way to every place that isn't one. Net worth and Budget used on top, worked
 * out when read from the Ledger's own derivations; then each place to read,
 * each with one figure from its App's glance (`lookUpFigure`);
 * then Add transaction, Import statement and Settings.
 */
export function MoneyLookUp() {
  const placesId = useId();
  const ledger = useLedgerGlance();
  const glance = { today: todayStr(), ledger, pocket: usePocketGlance(), prices: usePricesGlance() };
  return (
    <Page>
      <PageHeader title="Look up" />
      <MoneyFigures data-look-up-figures ledger={ledger} className="cq-sm:grid-cols-2" />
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

/** Add transaction (today's form: the Ledger's own Command's dialog), Import statement (spec #952) and Settings, at the bottom. */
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
      <ImportStatementButton size="touch" />
      <Link to="/module/money/settings" className={rowClass}>
        <Settings className="size-4 shrink-0" />
        <span className="min-w-0 flex-1">Settings</span>
        <ChevronRight className="text-muted-foreground size-4 shrink-0" />
      </Link>
    </div>
  );
}
