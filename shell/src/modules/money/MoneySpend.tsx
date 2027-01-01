import { useId, useState, type ReactNode } from "react";
import { CalendarPlus, ChevronDown, ChevronRight, Pencil, Plus, ReceiptText, Tag, Landmark } from "lucide-react";
import { Button, cn, EmptyState, Page, PageHeader, usePhone } from "@lifeline/ui";
import { allCommands, formatHuman } from "@lifeline/core";
import { formatCents } from "@lifeline/app-ledger";
import { AllowanceEditorDialog, faceColor, faceOf, SpendDialog, useRunningAllowances, type Allowance, type RunningAllowance, type Spend } from "@lifeline/app-pocket";

/** What the page has open over it: one of Pocket's own dialogs. */
type Open = { kind: "spend"; allowanceId: string } | { kind: "edit-spend"; spend: Spend } | { kind: "edit"; allowance: Allowance; spendCount: number } | { kind: "new" };

/**
 * Money's Spend (spec #948, ADR 0150): the page Money opens on. Every
 * Allowance running today, with what is left and how much that is a day,
 * read off Pocket (ADR 0100: the Module brings Pocket and the Ledger
 * together; Pocket owns the data and its dialogs). Tapping an Allowance opens
 * its Spends in place; with none running, New allowance. On the desk, a
 * "Not Pocket?" row offers the Ledger's and Prices' own forms; a phone's
 * Capture already does.
 */
export function MoneySpend() {
  const running = useRunningAllowances();
  const phone = usePhone();
  const [openId, setOpenId] = useState<string | undefined>();
  const [open, setOpen] = useState<Open | undefined>();
  const close = (o: boolean) => !o && setOpen(undefined);
  const listId = useId();

  return (
    <Page>
      <PageHeader title="Spend" />
      {running.length === 0 ? (
        <EmptyState
          action={
            <Button onClick={() => setOpen({ kind: "new" })}>
              <Plus /> New allowance
            </Button>
          }
        >
          No allowance is running today.
        </EmptyState>
      ) : (
        <section aria-labelledby={listId} className="grid min-w-0 gap-2">
          <h2 id={listId} className="text-muted-foreground text-sm font-medium">
            Allowances
          </h2>
          <AllowanceList
            running={running}
            openId={openId}
            onTap={(r) => setOpenId((id) => (id === r.allowance.id ? undefined : r.allowance.id))}
            onEdit={(r) => setOpen({ kind: "edit", allowance: r.allowance, spendCount: r.spends.length })}
            onSpendOn={(r) => setOpen({ kind: "spend", allowanceId: r.allowance.id })}
            onEditSpend={(spend) => setOpen({ kind: "edit-spend", spend })}
          />
        </section>
      )}
      {!phone && <NotPocket />}
      <SpendDialog open={open?.kind === "spend" || open?.kind === "edit-spend"} onOpenChange={close} allowanceId={open?.kind === "spend" ? open.allowanceId : undefined} spend={open?.kind === "edit-spend" ? open.spend : undefined} />
      <AllowanceEditorDialog open={open?.kind === "edit" || open?.kind === "new"} onOpenChange={close} allowance={open?.kind === "edit" ? open.allowance : undefined} spendCount={open?.kind === "edit" ? open.spendCount : 0} />
    </Page>
  );
}

/**
 * The running Allowances, one row each. What a tap does is the page's
 * (`onTap`): today it opens the Allowance's Spends in place (`openId`).
 */
export function AllowanceList({
  running,
  openId,
  onTap,
  onEdit,
  onSpendOn,
  onEditSpend,
}: {
  running: RunningAllowance[];
  openId: string | undefined;
  onTap: (r: RunningAllowance) => void;
  onEdit: (r: RunningAllowance) => void;
  onSpendOn: (r: RunningAllowance) => void;
  onEditSpend: (s: Spend) => void;
}) {
  return (
    <ul data-spend-allowances className="grid min-w-0 gap-2">
      {running.map((r) => (
        <AllowanceItem key={r.allowance.id} row={r} open={openId === r.allowance.id} onTap={() => onTap(r)} onEdit={() => onEdit(r)} onSpendOn={() => onSpendOn(r)} onEditSpend={onEditSpend} />
      ))}
    </ul>
  );
}

function AllowanceItem({ row, open, onTap, onEdit, onSpendOn, onEditSpend }: { row: RunningAllowance; open: boolean; onTap: () => void; onEdit: () => void; onSpendOn: () => void; onEditSpend: (s: Spend) => void }) {
  const spendsId = useId();
  const a = row.allowance;
  return (
    <li data-spend-allowance data-allowance-id={a.id} className="min-w-0 rounded-lg border">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={spendsId}
        onClick={onTap}
        className="hover:bg-accent focus-visible:ring-ring/50 flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg px-3 py-2 text-left outline-none focus-visible:ring-[3px]"
      >
        <Face allowance={a} />
        {/* The name keeps at least 10rem beside what is left; short of that, what is left wraps under it, whole. */}
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-3">
            <span data-spend-name className="min-w-0 grow basis-40 font-medium">
              {a.name}
            </span>
            <span data-spend-left className={cn("ml-auto shrink-0 text-lg font-semibold whitespace-nowrap tabular-nums", row.over && "text-destructive")}>
              {formatCents(row.left)}
            </span>
          </span>
          <Facts row={row} />
        </span>
        {open ? <ChevronDown className="text-muted-foreground size-4 shrink-0" /> : <ChevronRight className="text-muted-foreground size-4 shrink-0" />}
      </button>
      {open && (
        <div id={spendsId} data-spend-spends className="grid min-w-0 gap-2 border-t px-3 py-2">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={onEdit}>
              <Pencil /> Edit
            </Button>
            <Button variant="outline" size="sm" onClick={onSpendOn}>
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
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full text-base leading-none" style={{ background: `color-mix(in oklab, ${faceColor(allowance)} 25%, var(--card))` }}>
      {faceOf(allowance)}
    </span>
  );
}

/**
 * Given, days left counting today, and a day's worth: each a phrase that
 * never breaks inside, wrapping between them. On the last day it says so;
 * overspent, it ran out, and there is no day's worth to give.
 */
function Facts({ row }: { row: RunningAllowance }) {
  const facts: ReactNode[] = [`of ${formatCents(row.given)}`, row.lastDay ? "Last day" : `${row.daysLeft} days left`];
  if (row.over) facts.push(<span className="text-destructive">Ran out</span>);
  else if (row.daily !== undefined) facts.push(row.lastDay ? `${formatCents(row.daily)} today` : `${formatCents(row.daily)} a day`);
  return (
    <span data-spend-facts className="text-muted-foreground flex min-w-0 flex-wrap gap-x-2 text-sm tabular-nums">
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
            className="hover:bg-accent focus-visible:ring-ring/50 flex min-h-9 w-full min-w-0 items-center gap-3 rounded-md px-2 py-1 text-left text-sm outline-none focus-visible:ring-[3px] cq-max-md:min-h-11"
          >
            <span className="text-muted-foreground shrink-0 whitespace-nowrap">{formatHuman(s.date)}</span>
            <span className="min-w-0 flex-1">{s.label || <span className="text-muted-foreground">No label</span>}</span>
            <span className="shrink-0 whitespace-nowrap tabular-nums">{formatCents(s.amount)}</span>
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
