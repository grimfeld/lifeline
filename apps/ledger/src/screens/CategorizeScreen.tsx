import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Amount, Button, Card, CardContent, Checkbox, cn, EmptyState, KeyHint, Label, Page, PageHeader, pageMayTakeFocus, useNarrow, usePageKeys, usePhone } from "@lifeline/ui";
import { formatHuman } from "@lifeline/core";
import { Import, ListChecks, Pencil, Plus, SkipForward, Wand2 } from "lucide-react";
import { afterPick, afterSkip, afterUndo, choicesFor, FRESH, leftAfter, showing, suggestionFor, sweepOf, waitingOf, type CategorizeState, type CategorizeSuggestion } from "../domain/categorize";
import { formatCents } from "../domain/money";
import { normalizePayee, payeeCategoryIndex } from "../domain/suggest";
import { looksLikePaypal } from "../domain/paypal";
import { REGISTER_HREF, RULES_HREF, type LedgerAccount, type LedgerCategory, type Transaction } from "../domain/types";
import { categorizeTransaction, deleteRule, pinRule, useAccounts, useAllocations, useCategories, useCategorizeRules, useTransactions } from "../data/repo";
import { autoCategorize } from "../data/autoCategorize";
import { CategoryEditorDialog } from "../components/CategoryEditorDialog";
import { ImportDialog } from "../components/ImportDialog";
import { PaypalSweepDialog } from "../components/PaypalSweepDialog";
import { TransactionEditorDialog } from "../components/TransactionEditorDialog";

/** What the last act did, read out and shown under the Transaction; a pick offers Undo. */
interface Result {
  text: string;
  /** Which result this is, counted up: each is drawn anew, so one worded as the last is still read out. */
  seq?: number;
  failed?: boolean;
  /** The Transaction a pick filed, which Undo puts back. */
  undo?: Transaction;
  /** The Categorize rule that pick made (Always for this payee), which Undo removes. */
  ruleId?: string;
}

/** How a Transaction is named in what Categorize says. */
const nameOf = (t: Transaction) => t.payee || "This transaction";

/**
 * Categorize (spec #950): the uncategorized Transactions one at a time,
 * newest first (`domain/categorize.ts` decides which comes next). The
 * suggested Category is first and largest, decided exactly as the
 * Auto-categorize sweep decides it; each expense Category says what would be
 * left in the Transaction's month. A pick files it and shows the next, with
 * Undo; Skip leaves it waiting, behind the rest. Always for this payee makes
 * a pick a Categorize rule too, and Auto-categorize files all it can at once
 * (`data/autoCategorize.ts`, as the Transactions banner does). After each act the keyboard
 * focus goes to what comes next, and the result is read out.
 *
 * Around it: Edit, Rules and, for a PayPal payee, Name PayPal payees; at the
 * desk, every waiting Transaction listed beside, to choose from. What those
 * change is read off the ledger, so it shows here at once.
 */
export function CategorizeScreen() {
  const transactions = useTransactions();
  const accounts = useAccounts();
  const categories = useCategories();
  const allocations = useAllocations();
  const rules = useCategorizeRules();
  const narrow = useNarrow();
  const phone = usePhone();

  const [state, setState] = useState<CategorizeState>(FRESH);
  const [result, setShownResult] = useState<Result | null>(null);
  const said = useRef(0);
  const setResult = (r: Result) => setShownResult({ ...r, seq: ++said.current });
  const [saving, setSaving] = useState(false);
  /** Always for this payee: asked before the pick, off for each Transaction. */
  const [always, setAlways] = useState(false);
  const [newCategory, setNewCategory] = useState(false);
  const [importing, setImporting] = useState<LedgerAccount | undefined>();
  const [editing, setEditing] = useState<Transaction | undefined>();
  const [namingPaypal, setNamingPaypal] = useState(false);
  /** The Transaction a dialog was opened over, so focus isn't lost when what it changed takes it, or its button, away. */
  const openedOver = useRef<string | null>(null);
  /**
   * Where the keyboard focus goes once the next draw is in: to whatever is shown ("next"), or to this Transaction once it is back (an Undo).
   * That is its suggested Category; with none, the Categories as a group, so that Enter presses none of them.
   */
  const focusAfter = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  /** The shown Transaction's payee, amount and day: what the Categories and the suggestion say they are for, so focus on them names it. */
  const whatId = useId();

  const waiting = useMemo(() => waitingOf(transactions, state), [transactions, state]);
  const shown = waiting[0];
  /** The desk's list keeps the queue's own order: choosing one marks it where it stands. */
  const listed = useMemo(() => waitingOf(transactions, { ...state, shown: undefined }), [transactions, state]);
  const index = useMemo(() => payeeCategoryIndex(transactions), [transactions]);
  const byAccount = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const suggestion = useMemo(() => (shown ? suggestionFor(shown, index, rules) : null), [shown, index, rules]);
  /** The suggested Category, when it is one this Transaction can take (a deleted one, or one of the other kind, is no suggestion). */
  const suggested = suggestion && suggestion.why !== "never" && categories.some((c) => c.id === suggestion.categoryId && c.kind === shown?.kind) ? suggestion.categoryId : undefined;
  const choices = useMemo(() => (shown ? choicesFor(categories, shown, suggested) : []), [categories, shown, suggested]);
  /** What 1 to 9 pick from, in order: the choices after the suggestion, which is Enter's. */
  const others = suggested ? choices.slice(1) : choices;
  const left = useMemo(() => (shown ? leftAfter(categories, allocations, transactions, shown) : new Map<string, number | null>()), [categories, allocations, transactions, shown]);

  /** What Auto-categorize would do now: the button's count, and what it files. */
  const sweep = useMemo(() => sweepOf(waiting, index, rules), [waiting, index, rules]);

  useEffect(() => setAlways(false), [shown?.id]);

  const dialogOpen = newCategory || !!importing || !!editing || namingPaypal;

  /**
   * Whether Categorize has shown a Transaction yet: the first one takes the keyboard focus, as its keys act only while focus is inside the page;
   * one that arrives under a dialog waits for it to close. One arriving late (an import, a sync, Claude) takes it only when nothing else holds it,
   * so a field in another Window keeps it and that Window stays in front (`pageMayTakeFocus`). With nothing yet to focus (the Categories load
   * after the Transactions), it waits for them.
   */
  const arrived = useRef(false);
  useEffect(() => {
    const page = root.current;
    if (arrived.current || !shown || dialogOpen || !page) return;
    arrived.current = page.contains(document.activeElement) || !pageMayTakeFocus(page) || focusNext();
  }, [shown, dialogOpen, choices.length]);

  /**
   * The empty state's New category or Import that opened a dialog: that button goes once what the dialog made arrives, before or after
   * the dialog closes. Either way focus goes on to what comes next, not to the page.
   */
  const openedFromEmpty = useRef<HTMLElement | null>(null);
  function openFromEmpty(e: { currentTarget: HTMLElement }, open: () => void) {
    openedFromEmpty.current = e.currentTarget;
    open();
  }
  /** As the dialog closes: with its opener already gone, focus goes on at once. */
  function closedFromEmpty(e: Event) {
    const opener = openedFromEmpty.current;
    if (!opener || opener.isConnected) return;
    e.preventDefault();
    openedFromEmpty.current = null;
    focusNext();
  }
  useEffect(() => {
    if (!openedFromEmpty.current || newCategory || importing) return;
    // Focus went back to the opener, which then went: a tick later, once it has. While the opener stays, the closing dialog hands focus back to it.
    const timer = setTimeout(() => {
      if (document.activeElement !== document.body || openedFromEmpty.current?.isConnected) return;
      openedFromEmpty.current = null;
      focusNext();
    });
    return () => clearTimeout(timer);
  }, [newCategory, importing, shown?.id, choices.length]);

  useEffect(() => {
    const want = focusAfter.current;
    if (!want || (want !== "next" && shown?.id !== want)) return;
    focusAfter.current = null;
    focusNext();
  }, [shown, waiting.length, result]);

  useEffect(() => {
    const over = openedOver.current;
    if (!over || editing || namingPaypal) return;
    // A tick later: the closing dialog hands focus back to its opener first.
    const timer = setTimeout(() => {
      const gone = shown?.id !== over;
      if (gone) openedOver.current = null;
      if (gone || document.activeElement === document.body) focusNext();
    });
    return () => clearTimeout(timer);
  }, [editing, namingPaypal, shown, waiting.length]);

  /** Focus what comes next; whether there was anything to focus. */
  function focusNext(): boolean {
    const next = ["[data-categorize-suggested]", "[data-categorize-choices]", "[data-categorize-empty]"];
    const target = next.map((s) => root.current?.querySelector<HTMLElement>(s)).find(Boolean);
    target?.focus();
    return !!target;
  }

  /** Before a dialog over the shown Transaction: it stays the one shown for as long as it waits, whatever the dialog changes about it. */
  function holdShown(t: Transaction) {
    openedOver.current = t.id;
    setState((s) => showing(s, t.id));
  }

  /** A row of the desk's list. */
  function choose(id: string) {
    if (saving || id === shown?.id) return;
    focusAfter.current = id;
    setState((s) => showing(s, id));
  }

  async function pick(t: Transaction, c: LedgerCategory) {
    if (saving) return;
    setSaving(true);
    try {
      await categorizeTransaction(t.id, c.id);
    } catch {
      setResult({ text: `Couldn't file ${nameOf(t)} under ${c.title}. It's still here to try again.`, failed: true });
      setSaving(false);
      focusAfter.current = t.id;
      return;
    }
    const filed: Result = { text: `Filed ${nameOf(t)} under ${c.title}.`, undo: t };
    // The filing stands whether or not a rule can be made of it.
    if (always) {
      try {
        filed.ruleId = await pinRule(t.payee, c.id);
        filed.text = `Filed ${nameOf(t)} under ${c.title}, always for this payee.`;
      } catch (e) {
        filed.text += ` No rule made: ${e instanceof Error ? e.message : String(e)}.`;
        filed.failed = true;
      }
    }
    setSaving(false);
    setAlways(false);
    focusAfter.current = "next";
    setState((s) => afterPick(s, t.id));
    setResult(filed);
  }

  async function undo(t: Transaction, ruleId?: string) {
    if (saving) return;
    setSaving(true);
    try {
      await categorizeTransaction(t.id, "");
    } catch {
      // Undo stays, to try again, and keeps the keyboard focus.
      setResult({ text: `Couldn't undo: ${nameOf(t)} keeps its Category.`, failed: true, undo: t, ruleId });
      setSaving(false);
      return;
    }
    const back: Result = { text: `${nameOf(t)} is back, uncategorized.` };
    if (ruleId) {
      try {
        await deleteRule(ruleId);
        back.text = `${nameOf(t)} is back, uncategorized, and its rule is gone.`;
      } catch {
        back.text += " Its rule couldn't be removed: delete it in Rules.";
        back.failed = true;
      }
    }
    setSaving(false);
    focusAfter.current = t.id;
    setState((s) => afterUndo(s, t.id));
    setResult(back);
  }

  async function sweepInbox() {
    if (saving) return;
    setSaving(true);
    const { text, tone, filed } = await autoCategorize(sweep);
    setSaving(false);
    focusAfter.current = "next";
    setState((s) => filed.reduce(afterPick, s));
    setResult({ text, failed: tone === "error" });
  }

  function skip(t: Transaction) {
    if (saving) return;
    focusAfter.current = "next";
    setState((s) => afterSkip(s, t.id));
    setResult({ text: `Skipped ${nameOf(t)}. It comes round again once the rest are done.` });
  }

  usePageKeys(root, (e) => {
    if (!shown) return false;
    if (e.key.toLowerCase() === "s") {
      skip(shown);
      return true;
    }
    const c = e.key === "Enter" ? choices.find((x) => x.id === suggested) : others[digitOf(e) - 1];
    if (!c) return false;
    void pick(shown, c);
    return true;
  });

  const openAccounts = accounts.filter((a) => !a.archived);
  // Import statement (part 6 of #946) isn't here yet: today's Import on an Account, opened directly when there is only one.
  const importAction =
    openAccounts.length === 1 ? (
      <Button
        variant="outline"
        onClick={(e) => openFromEmpty(e, () => setImporting(openAccounts[0]))}
      >
        <Import /> Import
      </Button>
    ) : (
      <Button variant="outline" asChild>
        <Link to={`${REGISTER_HREF}?tab=accounts`}>
          <Import /> {openAccounts.length ? "Import on an Account" : "Add an account to import"}
        </Link>
      </Button>
    );

  return (
    <Page ref={root} width="wide">
      <div className="grid gap-1">
        <PageHeader title="Categorize" />
        <p className="text-muted-foreground text-sm tabular-nums">{waiting.length} waiting</p>
      </div>

      {/* The list sits beside only while the page itself has room for both (24rem and 18rem), and below otherwise: a Window's width counts Money's places too, so a breakpoint would crush the Transaction. */}
      <div className="flex flex-wrap items-start gap-4">
        <div className="grid min-w-0 flex-[999_1_24rem] gap-4">
          {shown ? (
            <>
              <Card data-categorize-card className="py-4">
                <CardContent className="grid gap-1 px-4">
                  <div id={whatId} className="grid gap-1">
                    <div className="flex items-baseline gap-3">
                      <p data-categorize-payee className="min-w-0 flex-1 text-lg font-medium">
                        {nameOf(shown)}
                      </p>
                      <SignedAmount t={shown} className="text-lg" />
                    </div>
                    <p className="text-muted-foreground text-sm">
                      {formatHuman(shown.date)}
                      {byAccount.get(shown.accountId) && <> · {byAccount.get(shown.accountId)!.title}</>}
                    </p>
                  </div>
                  {shown.note && <p className="text-sm">{shown.note}</p>}
                  <p className="text-muted-foreground text-sm">{whyOf(suggestion, suggested, shown, categories)}</p>
                </CardContent>
              </Card>

              {choices.length > 0 && normalizePayee(shown.payee) && (
                <Label data-categorize-always className="min-h-11 w-fit">
                  <Checkbox checked={always} disabled={saving} onCheckedChange={(v) => setAlways(v === true)} />
                  Always for this payee
                </Label>
              )}

              {/* The Categories go two to a row only where this column, narrower beside the list, has room for two names and their figures. */}
              {choices.length > 0 ? (
                <div key={shown.id} data-categorize-choices role="group" aria-label="Categories" aria-describedby={whatId} tabIndex={-1} className="focus-visible:ring-ring/(--focus-share) grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-2 rounded-lg outline-none focus-visible:ring-3">
                  {choices.map((c) => {
                    const first = c.id === suggested;
                    const at = others.indexOf(c);
                    const key = phone ? undefined : first ? "Enter" : at < 9 ? String(at + 1) : undefined;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        data-categorize-suggested={first || undefined}
                        aria-describedby={first ? whatId : undefined}
                        aria-keyshortcuts={key}
                        disabled={saving}
                        onClick={() => void pick(shown, c)}
                        className={cn(
                          "focus-visible:ring-ring/(--focus-share) flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm outline-none focus-visible:ring-3 disabled:opacity-50",
                          first ? "bg-primary text-primary-foreground hover:bg-primary/90 border-transparent py-3 text-base col-span-full" : "hover:bg-accent",
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{c.title}</span>
                          {first && <span className="block text-xs">Suggested</span>}
                        </span>
                        <LeftFigure left={left.get(c.id)} kind={shown.kind} onPrimary={first} />
                        {key && <KeyHint className={first ? undefined : "text-muted-foreground"}>{key}</KeyHint>}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  action={
                    <Button
                      onClick={(e) => openFromEmpty(e, () => setNewCategory(true))}
                    >
                      <Plus /> New category
                    </Button>
                  }
                >
                  No {shown.kind === "income" ? "income" : "expense"} Categories yet. Make one to file this under.
                </EmptyState>
              )}

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size={narrow ? "touch" : "default"} className={cn(narrow && "flex-1")} aria-keyshortcuts={phone ? undefined : "S"} onClick={() => skip(shown)}>
                  <SkipForward /> Skip
                  {!phone && <KeyHint className="text-muted-foreground">S</KeyHint>}
                </Button>
                <Button variant="outline" size={narrow ? "touch" : "default"} className={cn(narrow && "flex-1")} disabled={saving} onClick={() => void sweepInbox()}>
                  <Wand2 /> Auto-categorize ({sweep.filings.length})
                </Button>
                <Button
                  variant="outline"
                  size={narrow ? "touch" : "default"}
                  className={cn(narrow && "flex-1")}
                  onClick={() => {
                    holdShown(shown);
                    setEditing(shown);
                  }}
                >
                  <Pencil /> Edit
                </Button>
                <Button variant="outline" size={narrow ? "touch" : "default"} className={cn(narrow && "flex-1")} asChild>
                  <Link to={RULES_HREF}>
                    <ListChecks /> Rules
                  </Link>
                </Button>
                {!shown.paypalId && looksLikePaypal(shown.payee) && (
                  <Button
                    variant="outline"
                    size={narrow ? "touch" : "default"}
                    className={cn(narrow && "flex-1")}
                    onClick={() => {
                      holdShown(shown);
                      setNamingPaypal(true);
                    }}
                  >
                    <Wand2 /> Name PayPal payees
                  </Button>
                )}
              </div>
            </>
          ) : (
            <EmptyState data-categorize-empty tabIndex={-1} className="outline-none" action={importAction}>
              {transactions.length === 0 ? "Nothing imported yet. Import a bank statement, and what it brings waits here for a Category." : "Nothing waiting: every Transaction has a Category."}
            </EmptyState>
          )}

          <div className="flex min-h-11 items-center gap-2 text-sm">
            <p role="status" className={cn("min-w-0 flex-1", result?.failed && "text-destructive")}>
              {result && <span key={result.seq}>{result.text}</span>}
            </p>
            {result?.undo && (
              <Button variant="outline" size={narrow ? "touch" : "sm"} onClick={() => void undo(result.undo!, result.ruleId)}>
                Undo
              </Button>
            )}
          </div>
        </div>

        {!phone && shown && <WaitingList waiting={listed} shown={shown.id} onChoose={choose} />}
      </div>

      <CategoryEditorDialog open={newCategory} onOpenChange={setNewCategory} onCloseAutoFocus={closedFromEmpty} initialKind={shown?.kind === "income" ? "income" : "expense"} />
      {importing && <ImportDialog open onOpenChange={(o) => !o && setImporting(undefined)} account={importing} onCloseAutoFocus={closedFromEmpty} />}
      {editing && <TransactionEditorDialog open onOpenChange={(o) => !o && setEditing(undefined)} transaction={editing} />}
      {namingPaypal && <PaypalSweepDialog open onOpenChange={setNamingPaypal} />}
    </Page>
  );
}

/** The amount as Categorize writes it: signed by its kind, whole on one line, income in its colour. */
function SignedAmount({ t, className }: { t: Transaction; className?: string }) {
  return (
    <span className={cn("font-amount shrink-0 font-medium whitespace-nowrap tabular-nums", t.kind === "income" && "text-success", className)}>
      {t.kind === "income" ? "+" : "−"}
      {formatCents(t.amount)}
    </span>
  );
}

/** Every waiting Transaction, beside the shown one at the desk; choosing one shows it. */
function WaitingList({ waiting, shown, onChoose }: { waiting: Transaction[]; shown: string; onChoose: (id: string) => void }) {
  return (
    <section data-categorize-list aria-labelledby="categorize-waiting" className="grid min-w-0 flex-[1_1_18rem] gap-2">
      <h2 id="categorize-waiting" className="text-muted-foreground text-sm font-medium">
        Waiting
      </h2>
      <ul className="grid gap-1 p-1 cq-md:max-h-128 cq-md:overflow-y-auto">
        {waiting.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              aria-current={t.id === shown ? "true" : undefined}
              onClick={() => onChoose(t.id)}
              className={cn(
                "hover:bg-accent focus-visible:ring-ring/(--focus-share) flex min-h-11 w-full items-baseline gap-3 rounded-lg border px-3 py-2 text-left text-sm outline-none focus-visible:ring-3",
                t.id === shown && "bg-accent border-input",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{nameOf(t)}</span>
                <span className="block text-xs">{formatHuman(t.date)}</span>
              </span>
              <SignedAmount t={t} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The digit 1 to 9 a key stands for, or 0: read off the key's place too, for a layout that types something else there unshifted (AZERTY). */
function digitOf(e: KeyboardEvent): number {
  if (/^[1-9]$/.test(e.key)) return Number(e.key);
  return e.shiftKey ? 0 : Number(/^Digit([1-9])$/.exec(e.code)?.[1] ?? 0);
}

/** Why a Category is suggested, or that the payee is set to never, in a sentence. */
function whyOf(s: CategorizeSuggestion | null, suggested: string | undefined, t: Transaction, categories: LedgerCategory[]): string {
  if (s?.why === "never") return `${nameOf(t)} is set to never: no Category is suggested for it.`;
  const title = categories.find((c) => c.id === suggested)?.title;
  if (!s || !title) return "No suggestion: no Categorize rule or history knows this payee.";
  if (s.why === "rule") return `${title}, from your Categorize rule “${s.rule.match}”.`;
  return `${title}, from history: a Transaction from this or a similar payee went there.`;
}

/** What an expense Category would have left, in words as well as colour: "€12.50 left", "€3.00 over", or that it has no Target. Income shows none. */
function LeftFigure({ left, kind, onPrimary }: { left: number | null | undefined; kind: Transaction["kind"]; onPrimary: boolean }) {
  if (kind !== "expense" || left === undefined) return null;
  const quiet = onPrimary ? "" : "text-muted-foreground";
  if (left === null) return <span className={cn("shrink-0 text-xs whitespace-nowrap", quiet)}>No Target</span>;
  if (left < 0) return <span className={cn("shrink-0 text-xs font-medium whitespace-nowrap tabular-nums", !onPrimary && "text-destructive")}><Amount>{formatCents(-left)}</Amount> over</span>;
  return <span className={cn("shrink-0 text-xs whitespace-nowrap tabular-nums", quiet)}><Amount>{formatCents(left)}</Amount> left</span>;
}
