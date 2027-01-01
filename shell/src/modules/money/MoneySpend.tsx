import { useId, useRef, useState, type ReactNode, type Ref } from "react";
import { CalendarPlus, ChevronDown, ChevronRight, Pencil, Plus, ReceiptText, Tag, Landmark } from "lucide-react";
import { Amount, Button, cn, EmptyState, Input, Page, PageHeader, toast, toastWithUndo, ToggleGroup, ToggleGroupItem, useNarrow, usePhone } from "@lifeline/ui";
import { addDays, allCommands, formatHuman, todayStr } from "@lifeline/core";
import { AmountPad, usePadAmount, usePadKeys } from "@lifeline/parts";
import { formatCents, ImportStatementButton } from "@lifeline/app-ledger";
import { WithDeskFigures } from "./MoneyDeskFigures";
import { RenewCard, useRenewCard } from "./RenewCard";
import { SpendAgain } from "./SpendAgain";
import { addSpend, AllowanceEditorDialog, deleteSpend, faceColor, faceOf, SpendDialog, useRunningAllowances, type Allowance, type RunningAllowance, type Spend } from "@lifeline/app-pocket";

/** What the page has open over it: one of Pocket's own dialogs. */
type Open = { kind: "spend"; allowanceId: string } | { kind: "edit-spend"; spend: Spend } | { kind: "edit"; allowance: Allowance; spendCount: number } | { kind: "new" };

/** The day a Spend keyed on the pad is dated: today, or the day before (ADR 0081: any day, whatever the Allowance's period). */
type Day = "today" | "yesterday";

/**
 * Money's Spend (spec #948, ADR 0150): the page Money opens on. Every
 * Allowance running today, with what is left and how much that is a day,
 * read off Pocket (ADR 0100: the Module brings Pocket and the Ledger
 * together; Pocket owns the data and its dialogs). Key an amount on the pad
 * and tap the Allowance it came from; with nothing keyed in, a tap opens its
 * Spends in place. With none running, New allowance and no pad. On the desk,
 * the keyboard works the pad too (`usePadKeys`), and a "Not Pocket?" row
 * offers the Ledger's and Prices' own forms; a phone's Capture already does.
 * A Spend taken moves focus to the pad's amount, cleared for the next, and
 * scrolls it into view if it was not; its toast (a polite live region) tells
 * a screen reader what is left.
 *
 * On a phone the pad is pinned right above the Phone dock, the Allowances
 * scrolling in their own box above it, so it never covers one; a screen too
 * short for both (a phone on its side) scrolls as one page instead.
 */
export function MoneySpend() {
  const running = useRunningAllowances();
  const phone = usePhone();
  const [openId, setOpenId] = useState<string | undefined>();
  const [open, setOpen] = useState<Open | undefined>();
  const close = (o: boolean) => !o && setOpen(undefined);
  const listId = useId();
  const keyed = useKeyedSpend();
  const amountRef = useRef<HTMLOutputElement>(null);
  const renewal = useRenewCard();
  usePadKeys(keyed, { enabled: !phone && running.length > 0, within: amountRef });
  const take = async (r: RunningAllowance) => {
    if (await keyed.take(r)) amountRef.current?.focus();
  };

  const list = (
    // On a phone the list is a box of its own that scrolls above the pad, at least two rows high (min-h-36); it gives the rows' focus rings room (p-1, taken back by -m-1). Its heading is for screen readers there: the space goes to the Allowances.
    <section aria-labelledby={listId} className={cn("grid min-w-0 content-start gap-2", phone && "-m-1 min-h-36 flex-1 overflow-y-auto p-1")}>
      <h2 id={listId} className={cn("text-muted-foreground text-sm font-medium", phone && "sr-only")}>
        Allowances
      </h2>
      <AllowanceList
        running={running}
        openId={openId}
        keyed={keyed.cents}
        onTap={(r) => (keyed.cents > 0 ? void take(r) : setOpenId((id) => (id === r.allowance.id ? undefined : r.allowance.id)))}
        onEdit={(r) => setOpen({ kind: "edit", allowance: r.allowance, spendCount: r.spends.length })}
        onSpendOn={(r) => setOpen({ kind: "spend", allowanceId: r.allowance.id })}
        onEditSpend={(spend) => setOpen({ kind: "edit-spend", spend })}
      />
      <RenewCard renewal={renewal} as="h3" />
    </section>
  );

  return (
    // On a phone the page is exactly the height above the Phone dock, a column: the Allowances take what the pad leaves and scroll there. Shorter than the pad and two rows, it overflows and the whole page scrolls, the pad with it.
    <Page data-spend-page width="wide" className={cn(phone && running.length > 0 && "flex h-full flex-col gap-3 pb-0")}>
      {/* Import statement tops the page on the desk (spec #952), under the title where there is no room beside it; a phone finds it in Look up. */}
      <div className={cn("flex min-w-0 flex-wrap items-center gap-2", phone && "contents")}>
        <PageHeader title="Spend" className={cn(!phone && "flex-auto")} />
        {!phone && <ImportStatementButton />}
      </div>
      {/* Spend again heads Spend's column, level with the month's figures on the desk. */}
      <WithDeskFigures shown={!phone} top={running.length > 0 && <SpendAgain fallbackFocus={amountRef} className={cn(phone && "shrink-0")} />}>
        {running.length === 0 ? (
          <>
            <EmptyState
              action={
                <Button onClick={() => setOpen({ kind: "new" })}>
                  <Plus /> New allowance
                </Button>
              }
            >
              No allowance is running today.
            </EmptyState>
            <RenewCard renewal={renewal} />
          </>
        ) : phone ? (
          <>
            {list}
            <SpendPad keyed={keyed} amountRef={amountRef} dense className="shrink-0 pb-2" />
          </>
        ) : (
          // A wide column keeps the pad beside the Allowances (18rem: a column wide enough for its keys and Yesterday); a narrower one puts it under them. The column is its own container, beside the month's figures (`WithDeskFigures`).
          <div className="grid min-w-0 gap-4 cq-sm:grid-cols-[minmax(0,1fr)_18rem] cq-sm:items-start">
            {list}
            <SpendPad keyed={keyed} amountRef={amountRef} className="cq-sm:sticky cq-sm:top-4" />
          </div>
        )}
      </WithDeskFigures>
      {!phone && <NotPocket />}
      <SpendDialog open={open?.kind === "spend" || open?.kind === "edit-spend"} onOpenChange={close} allowanceId={open?.kind === "spend" ? open.allowanceId : undefined} spend={open?.kind === "edit-spend" ? open.spend : undefined} />
      <AllowanceEditorDialog open={open?.kind === "edit" || open?.kind === "new"} onOpenChange={close} allowance={open?.kind === "edit" ? open.allowance : undefined} spendCount={open?.kind === "edit" ? open.spendCount : 0} />
    </Page>
  );
}

/**
 * The Spend being keyed in: the pad's amount, what it was for and its day,
 * and `take`, which records it on an Allowance. A Spend taken clears all
 * three and offers Undo with what is left; one that can't be saved says so
 * and keeps them, to try again.
 */
export function useKeyedSpend() {
  const pad = usePadAmount();
  const [label, setLabel] = useState("");
  const [day, setDay] = useState<Day>("today");
  const saving = useRef(false);

  const take = async (r: RunningAllowance): Promise<boolean> => {
    const amount = pad.cents;
    if (amount <= 0 || saving.current) return false;
    saving.current = true;
    try {
      const today = todayStr();
      const id = await addSpend({ allowanceId: r.allowance.id, amount, date: day === "today" ? today : addDays(today, -1), label });
      pad.clear();
      setLabel("");
      setDay("today");
      toastWithUndo(`${r.allowance.name}: ${formatCents(r.left - amount)} left`, () => deleteSpend(id));
      return true;
    } catch {
      toast.error("The spend wasn't saved. What you keyed in is still there: tap the allowance again.");
      return false;
    } finally {
      saving.current = false;
    }
  };

  return { cents: pad.cents, press: pad.press, clear: pad.clear, label, setLabel, day, setDay, take };
}

export type KeyedSpend = ReturnType<typeof useKeyedSpend>;

/** The pad, with what the Spend was for and its day, Today or Yesterday, above the keys; `dense` on a phone, to leave the Allowances room. */
function SpendPad({ keyed, amountRef, dense = false, className }: { keyed: KeyedSpend; amountRef: Ref<HTMLOutputElement>; dense?: boolean; className?: string }) {
  // Thumb-sized in a narrow container, a phone's or a narrow Window's.
  const narrow = useNarrow();
  const size = narrow ? "touch" : "default";
  return (
    <div className={cn("min-w-0", className)}>
      <AmountPad cents={keyed.cents} onPress={keyed.press} format={formatCents} amountRef={amountRef} dense={dense}>
        <div className="flex min-w-0 flex-wrap gap-2">
          <Input aria-label="What it was for" placeholder="What for?" size={size} value={keyed.label} onChange={(e) => keyed.setLabel(e.target.value)} className="min-w-0 flex-1 basis-32" />
          <ToggleGroup aria-label="Day" className={cn(!narrow && "[--ring:var(--pad-choice-ring)]")} size={size} value={keyed.day} onValueChange={(v) => keyed.setDay(v as Day)}>
            <ToggleGroupItem value="today">
              Today
            </ToggleGroupItem>
            <ToggleGroupItem value="yesterday">
              Yesterday
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </AmountPad>
    </div>
  );
}

/**
 * The running Allowances, one row each. What a tap does is the page's
 * (`onTap`): with an amount keyed in (`keyed`, cents) it takes the Spend, and
 * each row shows what would be left; with none it opens the Allowance's
 * Spends in place (`openId`).
 */
export function AllowanceList({
  running,
  openId,
  keyed = 0,
  onTap,
  onEdit,
  onSpendOn,
  onEditSpend,
}: {
  running: RunningAllowance[];
  openId: string | undefined;
  keyed?: number;
  onTap: (r: RunningAllowance) => void;
  onEdit: (r: RunningAllowance) => void;
  onSpendOn: (r: RunningAllowance) => void;
  onEditSpend: (s: Spend) => void;
}) {
  return (
    <ul data-spend-allowances className="grid min-w-0 gap-2">
      {running.map((r) => (
        <AllowanceItem key={r.allowance.id} row={r} keyed={keyed} open={openId === r.allowance.id} onTap={() => onTap(r)} onEdit={() => onEdit(r)} onSpendOn={() => onSpendOn(r)} onEditSpend={onEditSpend} />
      ))}
    </ul>
  );
}

function AllowanceItem({ row, keyed, open, onTap, onEdit, onSpendOn, onEditSpend }: { row: RunningAllowance; keyed: number; open: boolean; onTap: () => void; onEdit: () => void; onSpendOn: () => void; onEditSpend: (s: Spend) => void }) {
  const spendsId = useId();
  const narrow = useNarrow();
  const a = row.allowance;
  // Ready to take the amount keyed in: the main button's colours, and what would be left. Going over says so in words, not only by its sign.
  const ready = keyed > 0;
  const left = ready ? row.left - keyed : row.left;
  return (
    <li data-spend-allowance data-allowance-id={a.id} data-ready={ready || undefined} className="min-w-0 rounded-lg border">
      <button
        type="button"
        aria-expanded={ready ? undefined : open}
        aria-controls={ready ? undefined : spendsId}
        onClick={onTap}
        className={cn(
          "focus-visible:ring-ring/(--focus-share) flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-left cq-max-md:py-1.5 outline-none focus-visible:ring-[3px]",
          ready ? "bg-ready text-ready-foreground hover:bg-ready/90" : "hover:bg-accent",
        )}
      >
        <Face allowance={a} />
        {/* The name keeps at least 10rem beside what is left; short of that, what is left wraps under it, whole. Never narrower than its widest amount: short of that, the arrow (or, with none, this) goes on a line of its own. */}
        <span className="grid max-w-full min-w-min flex-1 gap-0.5">
          <span className="flex min-w-auto flex-wrap items-baseline gap-x-3">
            {ready && <span className="sr-only">Spend {formatCents(keyed)} from </span>}
            <span data-spend-name className="min-w-0 grow basis-40 font-medium wrap-anywhere">
              {a.name}
            </span>
            {ready && <span className="sr-only">leaves</span>}
            <span data-spend-left className={cn("ml-auto shrink-0 font-amount text-lg font-semibold whitespace-nowrap tabular-nums", !ready && row.over && "text-destructive")}>
              {formatCents(left)}
            </span>
          </span>
          <Facts row={row} ready={ready} goesOver={ready && left < 0 && !row.over} />
        </span>
        {!ready && (open ? <ChevronDown className="text-muted-foreground ml-auto size-4 shrink-0" /> : <ChevronRight className="text-muted-foreground ml-auto size-4 shrink-0" />)}
      </button>
      {open && (
        <div id={spendsId} data-spend-spends className="grid min-w-0 gap-2 border-t px-3 py-2">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size={narrow ? "touch" : "sm"} onClick={onEdit}>
              <Pencil /> Edit
            </Button>
            <Button variant="outline" size={narrow ? "touch" : "sm"} onClick={onSpendOn}>
              <CalendarPlus /> Spend on another day
            </Button>
          </div>
          <SpendList spends={row.spends} onEditSpend={onEditSpend} />
        </div>
      )}
    </li>
  );
}

/** The Allowance's face: its emoji or first letter, over a tint of its colour (text on a tint, never on the bare slot). */
function Face({ allowance }: { allowance: Allowance }) {
  return (
    <span aria-hidden className="text-foreground grid size-8 shrink-0 place-items-center rounded-full text-base leading-none" style={{ background: `color-mix(in oklab, ${faceColor(allowance)} 25%, var(--card))` }}>
      {faceOf(allowance)}
    </span>
  );
}

/**
 * Given, days left counting today, and a day's worth: each a phrase that
 * never breaks inside, wrapping between them. On the last day it says so;
 * overspent, it ran out, and there is no day's worth to give.
 */
function Facts({ row, ready = false, goesOver = false }: { row: RunningAllowance; ready?: boolean; goesOver?: boolean }) {
  // On the main button's colours, its own text says it (the destructive colour would not read there): the words carry it.
  const warn = ready ? "font-medium" : "text-destructive";
  const facts: ReactNode[] = [<>of <Amount>{formatCents(row.given)}</Amount></>, row.lastDay ? "Last day" : `${row.daysLeft} days left`];
  if (goesOver) facts.push(<span className={warn}>Goes over</span>);
  else if (row.over) facts.push(<span className={warn}>Ran out</span>);
  else if (row.daily !== undefined) facts.push(<><Amount>{formatCents(row.daily)}</Amount> {row.lastDay ? "today" : "a day"}</>);
  return (
    <span data-spend-facts className={cn("flex min-w-auto flex-wrap gap-x-2 text-sm tabular-nums", ready ? "text-ready-foreground" : "text-muted-foreground")}>
      {facts.map((f, i) => (
        <span key={i} className="whitespace-nowrap">
          {f}
        </span>
      ))}
    </span>
  );
}

/** An open Allowance's Spends, newest first; tapping one opens it to edit or delete. */
function SpendList({ spends, onEditSpend }: { spends: Spend[]; onEditSpend: (s: Spend) => void }) {
  if (spends.length === 0) return <p className="text-muted-foreground text-sm">Nothing spent yet.</p>;
  return (
    <ul className="grid min-w-0 gap-0.5">
      {spends.map((s) => (
        <li key={s.id} className="min-w-0">
          <button
            type="button"
            onClick={() => onEditSpend(s)}
            className="hover:bg-accent focus-visible:ring-ring/(--focus-share) flex min-h-9 w-full min-w-0 flex-wrap items-center gap-x-3 rounded-md px-2 py-1 text-left text-sm outline-none focus-visible:ring-[3px] cq-max-md:min-h-11"
          >
            <span className="text-muted-foreground shrink-0 whitespace-nowrap">{formatHuman(s.date)}</span>
            {/* The label keeps at least 4rem; short of that, the amount wraps under it, whole. */}
            <span className="min-w-0 grow basis-16">{s.label || <span className="text-muted-foreground">No label</span>}</span>
            <span className="font-amount ml-auto shrink-0 whitespace-nowrap tabular-nums">{formatCents(s.amount)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** What is not a Spend, one tap away at the desk: the Ledger's and Prices' own capture forms. */
const NOT_POCKET = [
  { command: "ledger.add", label: "Transaction", icon: Landmark },
  { command: "prices.add", label: "Price", icon: Tag },
  { command: "prices.receipt", label: "Receipt", icon: ReceiptText },
];

function NotPocket() {
  const [opened, setOpened] = useState<string | undefined>();
  const titleId = useId();
  const commands = allCommands();
  const offered = NOT_POCKET.flatMap((n) => {
    const dialog = commands.find((c) => c.id === n.command)?.dialog;
    return dialog ? [{ ...n, Dialog: dialog }] : [];
  });
  if (offered.length === 0) return null;
  const Opened = offered.find((o) => o.command === opened)?.Dialog;
  return (
    <div data-spend-not-pocket role="group" aria-labelledby={titleId} className="flex min-w-0 flex-wrap items-center gap-2 border-t pt-4">
      <span id={titleId} className="text-muted-foreground text-sm">
        Not Pocket?
      </span>
      {offered.map(({ command, label, icon: Icon }) => (
        <Button key={command} variant="outline" size="sm" onClick={() => setOpened(command)}>
          <Icon /> {label}
        </Button>
      ))}
      {Opened && <Opened open onOpenChange={(o) => !o && setOpened(undefined)} />}
    </div>
  );
}
