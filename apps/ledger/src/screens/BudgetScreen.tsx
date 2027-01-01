import { useId, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { Link } from "react-router";
import { Amount, Button, EmptyState, Page, PageHeader, PhoneDock, cn, useNarrow, usePhone } from "@lifeline/ui";
import { todayStr } from "@lifeline/core";
import { AmountPad, usePadKeys } from "@lifeline/parts";
import { ChevronLeft, ChevronRight, List, Pencil, Plus } from "lucide-react";
import { CATEGORIZE_HREF, categoryTransactionsHref, type LedgerCategory, type MonthStr } from "../domain/types";
import { averageSpent, budgetRows, formatMonth, hasOwnTarget, incomeByCategory, monthAdd, monthName, thisMonth, totalOver, uncategorizedSpent, type BudgetRow } from "../domain/derive";
import { formatCents } from "../domain/money";
import { useAllocations, useCategories, useTransactions } from "../data/repo";
import { CategoryEditorDialog } from "../components/CategoryEditorDialog";
import { ImportStatementButton } from "../components/ImportStatementButton";
import { useKeyedTarget, type KeyedTargetState } from "./useKeyedTarget";

/**
 * Targets (spec #951), the Budget with a pad (ADR 0033): one month of policy
 * over the fact ledger — the month's income, spending, Targets and what is
 * over at the top, then Target / spent / what is left per expense Category,
 * accumulating pots with their balance, the uncategorized inbox loud (it
 * leads to Categorize), income below. Choose a Category, key its Target in on the pad and its bar and
 * what is left move at once (`useKeyedTarget`, read by `budgetRows` as a
 * live Target); nothing is saved until Set for the month shown, which writes
 * that month's Allocation override only. Usual removes it. An income
 * Category opens its editor, as the Budget did.
 *
 * The pad sits beside the Categories in a wide container and under them in
 * a narrow one. On a phone it opens only once a Category is chosen, pinned
 * right above the Phone dock as Spend's is, everything else scrolling in its
 * own box above it with that Category kept in view; Cancel closes it.
 * On the desk the keyboard works it once a Category is chosen (`usePadKeys`).
 * A Target set chooses the next expense Category in the page's order and moves
 * focus to it (after the last, New category gets focus and the choice clears);
 * its toast, a polite live region, tells a screen reader the result.
 */
export function BudgetScreen() {
  const categories = useCategories();
  const allocations = useAllocations();
  const transactions = useTransactions();
  const [month, setMonth] = useState<MonthStr>(thisMonth(todayStr()));
  const [editing, setEditing] = useState<LedgerCategory | undefined>();
  const [addOpen, setAddOpen] = useState(false);
  const keyed = useKeyedTarget({ month, categories, allocations });
  const amountRef = useRef<HTMLOutputElement>(null);
  const listId = useId();
  const phone = usePhone();
  const narrow = useNarrow();
  const bodyRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  usePadKeys({ cents: keyed.keyedCents, keyedIn: keyed.keyedIn, press: keyed.press, clear: keyed.clear }, { enabled: !phone && !!keyed.chosen, within: amountRef });

  const set = async () => {
    const id = keyed.chosen?.id;
    if (!(await keyed.set())) return;
    const stops = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-target-choose], [data-target-new]") ?? []);
    const categoryOf = (el?: Element) => el?.closest("[data-category-id]")?.getAttribute("data-category-id") ?? undefined;
    const at = stops.findIndex((el) => categoryOf(el) === id);
    const next = at >= 0 ? stops[at + 1] : undefined;
    if (!next) return;
    // The choice goes with the focus, so what is typed next is the focused Category's; New category has none.
    keyed.choose(categoryOf(next));
    next.focus();
  };

  const page = (by: number) => {
    setMonth((m) => monthAdd(m, by));
    keyed.clear();
  };

  const rows = useMemo(() => budgetRows(categories, allocations, transactions, month, keyed.live), [categories, allocations, transactions, month, keyed.live]);
  const inbox = uncategorizedSpent(transactions, month);
  const income = useMemo(() => incomeByCategory(transactions, month), [transactions, month]);
  const incomeCategories = categories.filter((c) => c.kind === "income");

  const groups = useMemo(() => {
    const out = new Map<string, BudgetRow[]>();
    for (const row of rows) {
      const g = row.category.group || "";
      out.set(g, [...(out.get(g) ?? []), row]);
    }
    return Array.from(out.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [rows]);

  const totalTarget = rows.reduce((s, r) => s + r.target, 0);
  const totalSpent = rows.reduce((s, r) => s + r.spent, 0) + inbox;
  const totalIncome = Array.from(income.values()).reduce((s, v) => s + v, 0);
  const over = totalOver(rows);
  const figures = [
    ["Income", totalIncome],
    ["Spent", totalSpent],
    ["Targets", totalTarget],
    ["Over", over],
  ] as const;

  const chosenId = keyed.chosen?.id;
  const chosenSpent = rows.find((r) => r.category.id === chosenId)?.spent ?? 0;
  const chosenAverage = useMemo(() => (chosenId ? averageSpent(transactions, chosenId, month, todayStr()) : 0), [transactions, chosenId, month]);

  // A phone's pad is there only with a Category chosen, and takes the bottom of the page from the rest.
  const pinned = phone && !!chosenId;
  const rowOf = (id: string) => [...(bodyRef.current?.querySelectorAll<HTMLElement>("[data-target-row]") ?? [])].find((r) => r.dataset.categoryId === id);
  // The pad opening takes room: bring the chosen Category into what is left above it (its top, where its name is, if it is taller).
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const row = pinned && chosenId ? rowOf(chosenId) : undefined;
    if (body && row) row.scrollIntoView({ block: row.offsetHeight > body.clientHeight ? "start" : "nearest" });
  }, [pinned, chosenId]);

  // Cancel goes with the pad, so focus goes back to the Category it was opened for, which scrolls it into view.
  const [cancelled, setCancelled] = useState<string | undefined>();
  useLayoutEffect(() => {
    if (!cancelled) return;
    rowOf(cancelled)?.querySelector<HTMLElement>("[data-target-choose]")?.focus();
    setCancelled(undefined);
  }, [cancelled]);
  const cancel = () => {
    setCancelled(chosenId);
    keyed.choose(undefined);
  };

  // What the pad gets wherever it sits.
  const padProps = { keyed, month, spent: chosenSpent, average: chosenAverage, amountRef, onSet: () => void set() };

  const list = (
    <section ref={listRef} aria-labelledby={listId} className="grid min-w-0 content-start gap-4">
      <h2 id={listId} className="sr-only">
        Categories
      </h2>
      {groups.map(([group, groupRows]) => (
        <div key={group} className="grid min-w-0 gap-1.5">
          {group && <h3 className="text-muted-foreground text-sm font-medium">{group}</h3>}
          <ul className="grid min-w-0 gap-1.5">
            {groupRows.map((row) => (
              <TargetRow key={row.category.id} row={row} chosen={keyed.chosen?.id === row.category.id} hasOverride={hasOwnTarget(allocations, row.category.id, month)} onChoose={() => keyed.choose(row.category.id)} onEdit={() => setEditing(row.category)} />
            ))}
          </ul>
        </div>
      ))}
      <div>
        <Button data-target-new variant="outline" size={narrow ? "touch" : "default"} onClick={() => setAddOpen(true)}>
          <Plus /> New category
        </Button>
      </div>
      {incomeCategories.length > 0 && (
        <div className="grid min-w-0 gap-1.5">
          <h3 className="text-muted-foreground text-sm font-medium">Income</h3>
          {incomeCategories.map((c) => (
            <button key={c.id} type="button" className="hover:bg-accent focus-visible:ring-ring/(--focus-share) flex min-w-0 items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm outline-none focus-visible:ring-3 cq-max-md:min-h-11" onClick={() => setEditing(c)}>
              <span className="min-w-0 flex-1">{c.title}</span>
              <span className="font-amount shrink-0 whitespace-nowrap tabular-nums">{formatCents(income.get(c.id) ?? 0)}</span>
              {c.target > 0 && <span className="text-muted-foreground shrink-0 text-xs whitespace-nowrap tabular-nums">expected <Amount>{formatCents(c.target)}</Amount></span>}
            </button>
          ))}
        </div>
      )}
    </section>
  );

  return (
    // On a phone with the pad open, the page is exactly the height above the Phone dock, a column: the rest takes what the pad leaves and scrolls there. Shorter than the pad and a row, it overflows and the whole page scrolls, the pad with it.
    <Page width="wide" className={cn(pinned && "flex h-full flex-col gap-3 pb-0")}>
      {/* Import statement tops the page on the desk (spec #952), under the month where there is no room beside it; a phone finds it in Look up. */}
      <div className={cn("flex min-w-0 flex-wrap items-center gap-2", phone && "contents")}>
        <PageHeader title="Targets" className={cn(!phone && "flex-auto")}>
          <PhoneDock order={1}>
            <Button size={phone ? "touch" : "icon-sm"} variant="outline" onClick={() => page(-1)} aria-label="Previous month">
              <ChevronLeft />
            </Button>
            <span className="w-40 text-center font-medium">{formatMonth(month)}</span>
            <Button size={phone ? "touch" : "icon-sm"} variant="outline" onClick={() => page(1)} aria-label="Next month">
              <ChevronRight />
            </Button>
          </PhoneDock>
        </PageHeader>
        {!phone && <ImportStatementButton />}
      </div>

      {/* The box gives the rows' focus rings room when it scrolls (p-1, taken back by -m-1). */}
      <div ref={bodyRef} data-target-body className={cn("grid min-w-0 content-start gap-4", pinned && "-m-1 min-h-36 flex-1 overflow-y-auto p-1")}>
        <dl data-target-totals className="flex min-w-0 flex-wrap gap-x-6 gap-y-1 text-sm">
          {figures.map(([name, cents]) => (
            <div key={name} className="flex items-baseline gap-1 whitespace-nowrap">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className={cn("font-amount font-medium tabular-nums", name === "Over" && cents > 0 && "text-destructive")}>{formatCents(cents)}</dd>
            </div>
          ))}
        </dl>

        {inbox > 0 && (
          <Link
            data-target-uncategorized
            to={CATEGORIZE_HREF}
            className="border-warning/50 bg-warning/10 hover:bg-warning/20 focus-visible:ring-ring/(--focus-share) flex min-h-11 min-w-0 flex-wrap items-center gap-x-2 rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-3"
          >
            <span>
              Uncategorized spending this month: <span className="font-amount font-medium whitespace-nowrap tabular-nums">{formatCents(inbox)}</span>. It counts nowhere yet.
            </span>
            <span className="font-medium underline">Categorize it</span>
          </Link>
        )}

        {rows.length === 0 ? (
          <>
            <EmptyState>No expense categories yet — Targets are set on them.</EmptyState>
            {list}
          </>
        ) : (
          // A wide container keeps the pad beside the Categories (18rem: a column wide enough for its keys and Set for the longest month); a narrower one puts it under them.
          <div className="grid min-w-0 gap-4 cq-lg:grid-cols-[minmax(0,1fr)_18rem] cq-lg:items-start">
            {list}
            {!phone && <TargetPad {...padProps} className="cq-lg:sticky cq-lg:top-4" />}
          </div>
        )}
      </div>
      {pinned && <TargetPad {...padProps} onCancel={cancel} dense className="shrink-0 pb-2" />}

      <CategoryEditorDialog open={addOpen} onOpenChange={setAddOpen} />
      <CategoryEditorDialog open={!!editing} onOpenChange={(o) => !o && setEditing(undefined)} category={editing} />
    </Page>
  );
}

/** The pad's key colours, as `AmountPad`'s keys wear them. */
const PAD_KEY = "bg-pad-key text-pad-foreground hover:bg-pad-key/80 hover:text-pad-foreground";

/**
 * The pad, with the chosen Category's name and the Target it had above the
 * keys, then Spent and Average (each puts its amount on the pad, unsaved,
 * and is left out when zero), Set for the month shown, Usual and, given
 * `onCancel` (a phone, where the pad can be closed), Cancel. With no
 * Category chosen it says to choose one, and its keys do nothing.
 */
function TargetPad({
  keyed,
  onSet,
  month,
  spent,
  average,
  amountRef,
  onCancel,
  dense = false,
  className,
}: {
  keyed: KeyedTargetState;
  /** Set for the month shown was pressed. */
  onSet: () => void;
  month: MonthStr;
  /** The chosen Category's spending in the month shown. */
  spent: number;
  /** Its `averageSpent`. */
  average: number;
  amountRef?: Ref<HTMLOutputElement>;
  /** Given, the pad can be closed (a phone). */
  onCancel?: () => void;
  dense?: boolean;
  className?: string;
}) {
  // Thumb-sized in a narrow container, a phone's or a narrow Window's.
  const size = useNarrow() ? "touch" : "default";
  const chosen = keyed.chosen;
  return (
    <div data-target-pad className={cn("min-w-0", className)}>
      <AmountPad cents={keyed.padCents} onPress={keyed.press} format={formatCents} amountRef={amountRef} dense={dense}>
        {chosen ? (
          <div className="grid min-w-0 gap-2">
            <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm">
              <span data-target-pad-name className="min-w-0 grow font-medium">
                {chosen.title}
              </span>
              <span className="text-pad-foreground/80 whitespace-nowrap tabular-nums">{keyed.cents === null ? `Target for ${formatMonth(month)}` : <>Was <Amount>{formatCents(keyed.target)}</Amount></>}</span>
            </p>
            {(spent > 0 || average > 0) && (
              <div className="flex min-w-0 flex-wrap gap-2">
                {spent > 0 && (
                  <Button size={size} variant="ghost" onClick={() => keyed.put(spent)} className={cn(PAD_KEY, "flex-1 tabular-nums")}>
                    <span>
                      Spent <Amount>{formatCents(spent)}</Amount>
                    </span>
                  </Button>
                )}
                {average > 0 && (
                  <Button size={size} variant="ghost" onClick={() => keyed.put(average)} className={cn(PAD_KEY, "flex-1 tabular-nums")}>
                    <span>
                      Average <Amount>{formatCents(average)}</Amount>
                    </span>
                  </Button>
                )}
              </div>
            )}
            <div className="flex min-w-0 flex-wrap gap-2">
              <Button size={size} disabled={keyed.cents === null} onClick={onSet} className="bg-pad-button text-pad-button-foreground hover:bg-pad-button/80 min-w-0 flex-1">
                Set for {monthName(month, todayStr())}
              </Button>
              <Button size={size} variant="ghost" onClick={() => void keyed.usual()} className={PAD_KEY}>
                Usual
              </Button>
              {onCancel && (
                <Button size={size} variant="ghost" onClick={onCancel}>
                  Cancel
                </Button>
              )}
            </div>
          </div>
        ) : (
          <p className="text-pad-foreground/80 text-sm">Choose a category to set its Target.</p>
        )}
      </AmountPad>
    </div>
  );
}

/**
 * One expense Category: its name and marks (pot, this month only), spent,
 * its Target and what is left (or the pot's balance), and its bar. Tapping
 * it chooses it for the pad; chosen, it offers Edit and its Transactions.
 * Over says so in words, not only by colour.
 */
function TargetRow({ row, chosen, hasOverride, onChoose, onEdit }: { row: BudgetRow; chosen: boolean; hasOverride: boolean; onChoose: () => void; onEdit: () => void }) {
  const narrow = useNarrow();
  const category = row.category;
  // Untracked (no Target, no pot): spending is just spending — never red, never a full bar.
  const over = row.available !== null && row.available < 0;
  const ratio = row.target > 0 ? Math.min(1, row.spent / row.target) : 0;
  return (
    <li data-target-row data-category-id={category.id} data-chosen={chosen || undefined} className={cn("min-w-0 rounded-lg border", chosen && "border-primary")}>
      <button
        type="button"
        data-target-choose
        aria-current={chosen || undefined}
        onClick={onChoose}
        className="hover:bg-accent focus-visible:ring-ring/(--focus-share) grid w-full min-w-0 gap-1.5 rounded-lg px-3 py-2 text-left outline-none focus-visible:ring-3"
      >
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
          {/* The name keeps at least 10rem beside the figures; short of that, they wrap under it, whole. */}
          <span data-target-name className="min-w-0 grow basis-40 font-medium">
            {category.title}
            {category.accumulating && <span className="text-muted-foreground ml-1.5 text-xs font-normal">(pot)</span>}
            {hasOverride && <span className="text-muted-foreground ml-1.5 text-xs font-normal">· this month only</span>}
          </span>
          <span className="ml-auto flex max-w-full min-w-0 flex-wrap items-baseline justify-end gap-x-3">
            <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums"><Amount>{formatCents(row.spent)}</Amount> spent</span>
            {row.target > 0 && (
              <span data-target-of className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">
                of <Amount>{formatCents(row.target)}</Amount>
              </span>
            )}
            {row.available === null ? (
              <span className="text-muted-foreground text-xs whitespace-nowrap">no Target</span>
            ) : (
              <span className={cn("font-medium whitespace-nowrap tabular-nums", over ? "text-destructive" : "text-success")}>
                <span data-target-left className="font-amount">{formatCents(Math.abs(row.available))}</span> {over ? "over" : "left"}
              </span>
            )}
          </span>
        </span>
        <span className="bg-muted block h-1.5 overflow-hidden rounded-full">
          <span data-target-bar className={cn("block h-full rounded-full", over ? "bg-destructive" : "bg-primary")} style={{ width: `${ratio * 100}%` }} />
        </span>
      </button>
      {chosen && (
        <div className="flex flex-wrap gap-2 border-t px-3 py-2">
          <Button variant="outline" size={narrow ? "touch" : "sm"} onClick={onEdit} aria-label={`Edit ${category.title}`}>
            <Pencil /> Edit
          </Button>
          <Button variant="outline" size={narrow ? "touch" : "sm"} asChild>
            <Link data-target-transactions to={categoryTransactionsHref(category.id)}>
              <List /> Transactions
            </Link>
          </Button>
        </div>
      )}
    </li>
  );
}
