import { useId, type ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle, cn } from "@lifeline/ui";
import { appById, cardById } from "@lifeline/core";
import { useLedgerGlance } from "@lifeline/app-ledger";
import { MoneyFigures } from "./MoneyFigures";

/**
 * Spend's content with the month's figures beside it (`shown`, on the desk):
 * a column of their own on the right in a container of 48rem or more (16rem,
 * wide enough for an amount in the billions), under Spend in a narrower one.
 * Spend's column is a container of its own. `top` (Spend again) heads that
 * column, outside its container, so the figures start level with it and
 * its `cq-` classes still measure the Window. Without the figures, `top`
 * then the content.
 */
export function WithDeskFigures({ shown, top, children }: { shown: boolean; top?: ReactNode; children: ReactNode }) {
  if (!shown)
    return (
      <>
        {top}
        {children}
      </>
    );
  return (
    <div className="grid min-w-0 gap-4 cq-md:grid-cols-[minmax(0,1fr)_16rem] cq-md:items-start">
      <div className="grid min-w-0 content-start gap-4">
        {top}
        {/* Spend's own column is the container its `cq-` classes measure, so the pad goes beside the Allowances only when the column, not the Window, has room; `useNarrow()` still answers for the Window. */}
        <div className="content-container grid min-w-0 content-start gap-4">{children}</div>
      </div>
      <MoneyDeskFigures />
    </div>
  );
}

/**
 * The month's figures beside Spend, on the desk (spec #949): net worth, with
 * how it moved over the last 30 days, and Budget used, the figures Look up
 * shows on a phone; then the Ledger's Upcoming bills and Budget this month
 * Cards, as Overview shows them. The Cards come from the registry, so the
 * Module brings the Ledger in without reaching into it (ADR 0100). With no
 * open Account yet there is no net worth and no bills.
 */
function MoneyDeskFigures({ className }: { className?: string }) {
  const headingId = useId();
  const ledger = useLedgerGlance();
  const accounts = ledger.netWorth !== undefined;
  return (
    <section data-spend-figures aria-labelledby={headingId} className={cn("grid min-w-0 content-start gap-3", className)}>
      <h2 id={headingId} className="sr-only">
        This month
      </h2>
      <MoneyFigures ledger={ledger} trend />
      {accounts && <DeskCard cardId="ledger.dues" />}
      <DeskCard cardId="ledger.budget-month" />
    </section>
  );
}

/**
 * One of an App's Cards, with its content as Overview shows it, under its
 * title; a long one scrolls inside its box, so the Cards after it stay in
 * view. Nothing when its App is not registered.
 */
function DeskCard({ cardId }: { cardId: string }) {
  const def = cardById(cardId);
  if (!def) return null;
  const Body = def.component;
  return (
    <Card data-spend-card className="min-w-0 gap-2 overflow-hidden py-3">
      <CardHeader className="flex items-center gap-2 px-3">
        <CardTitle className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: appById(def.appId)?.color ?? "var(--muted-foreground)" }} />
          <span data-spend-card-title>{def.title}</span>
        </CardTitle>
      </CardHeader>
      {/* 9rem: two or three rows of a Card, so both Cards start in view beside Spend in a 680 px high Window. */}
      <CardContent className="max-h-36 min-h-0 overflow-y-auto px-3">
        <Body settings={{}} configure={() => {}} />
      </CardContent>
    </Card>
  );
}
