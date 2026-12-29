import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Button, EmptyState, Page, PageHeader, PhoneDock, ToggleGroup, ToggleGroupItem, cn, useNarrow } from "@lifeline/ui";
import { excerpt, todayStr, useAllDocumentsFresh } from "@lifeline/core";
import { useNotes } from "../data/repo";
import { PERIOD_KINDS, PERIOD_LABELS, isPeriodKind, type PeriodKind } from "../domain/periods";
import { currentReviews, reviewShelf, type CurrentReview, type ShelfReview } from "../domain/reviews";
import { periodHref } from "../domain/types";

/** How many past reviews the shelf shows at first, and adds with each Show older. */
const PAGE = 12;

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const daysLeft = (n: number) => (n === 0 ? "last day" : `${plural(n, "day")} left`);

/** One of this week, month, quarter and year: the days left in it and its opening words, or that it has none once the store is read (`fresh`). */
function CurrentRow({ r, fresh }: { r: CurrentReview; fresh: boolean }) {
  return (
    <Link to={periodHref(r.key)} className="hover:bg-accent grid min-w-0 content-start gap-1 rounded-lg border p-3">
      <span className="flex min-w-0 items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{PERIOD_LABELS[r.kind].this}</span>
        <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{daysLeft(r.daysLeft)}</span>
      </span>
      <span className="text-muted-foreground min-w-0 truncate text-xs">{r.label}</span>
      <span className={cn("font-reading line-clamp-2 min-w-0 text-sm", !r.written && "text-muted-foreground")}>{r.written ? excerpt(r.words, 200) : fresh ? "Not written yet" : "\u00a0"}</span>
    </Link>
  );
}

/** A past review on the shelf: its words when written, else how many written Days it can draw on. */
function ShelfRow({ r, touch }: { r: ShelfReview; touch: boolean }) {
  return (
    <Link to={periodHref(r.key)} className={cn("hover:bg-accent grid min-w-0 content-center gap-0.5 rounded-lg border px-3 py-2", touch && "min-h-11")}>
      <span className="flex min-w-0 items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.label}</span>
        {!r.written && <span className="text-muted-foreground shrink-0 text-xs">not written</span>}
      </span>
      <span className="text-muted-foreground line-clamp-2 min-w-0 text-sm">
        {r.written ? excerpt(r.words, 200) : r.days > 0 ? `${plural(r.days, "written Day")} to draw on` : "No written Day to draw on"}
      </span>
    </Link>
  );
}

/**
 * /app/journal/p — the Journal's Reviews place (ADR 0148): this week, month,
 * quarter and year, then a shelf of the past ones by the stretch chosen
 * (`?by=month`), newest first, written or not. Opening one goes to its review;
 * an unwritten past one offers Start the review there and makes nothing.
 */
export function ReviewsScreen() {
  const [params, setParams] = useSearchParams();
  const asked = params.get("by");
  const by: PeriodKind = isPeriodKind(asked) ? asked : "week";
  const today = todayStr();
  const notes = useNotes();
  const fresh = useAllDocumentsFresh();
  const narrow = useNarrow();
  const [shown, setShown] = useState(PAGE);
  const current = useMemo(() => currentReviews(today, notes), [today, notes]);
  const shelf = useMemo(() => reviewShelf(by, today, notes, shown), [by, today, notes, shown]);

  const choose = (k: string) => {
    setShown(PAGE);
    setParams(k === "week" ? {} : { by: k }, { replace: true });
  };

  return (
    <Page>
      <PageHeader title="Reviews" />
      <section aria-label="Current reviews" className="grid gap-2 cq-md:grid-cols-2">
        {current.map((r) => (
          <CurrentRow key={r.kind} r={r} fresh={fresh} />
        ))}
      </section>
      <section aria-labelledby="past-reviews" className="grid gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id="past-reviews" className="text-muted-foreground min-w-0 flex-1 text-sm font-medium">
            Past reviews
          </h2>
          <PhoneDock order={1}>
            <ToggleGroup aria-label="Past reviews by" value={by} onValueChange={choose} className={cn(narrow && "min-h-11")}>
              {PERIOD_KINDS.map((k) => (
                <ToggleGroupItem key={k} value={k}>
                  {PERIOD_LABELS[k].many}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </PhoneDock>
        </div>
        {shelf.rows.length === 0
          ? fresh && <EmptyState>No past review yet: the shelf fills as the {PERIOD_LABELS[by].many.toLowerCase()} you write in go by.</EmptyState>
          : shelf.rows.map((r) => <ShelfRow key={r.key} r={r} touch={narrow} />)}
        {shelf.more && (
          <Button variant="outline" size={narrow ? "touch" : "sm"} className="justify-self-center" onClick={() => setShown((n) => n + PAGE)}>
            Show older
          </Button>
        )}
      </section>
    </Page>
  );
}
