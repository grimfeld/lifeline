import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode, type Ref } from "react";
import { Link } from "react-router";
import { chordLabel, useUnlinkedIn, type LinkIndex } from "@lifeline/core";
import { Button, Sheet, SheetContent, SheetTitle, Tabs, TabsContent, TabsList, TabsTrigger, Tip, cn, useNarrow } from "@lifeline/ui";
import { ArrowLeft, ArrowRight, PanelBottomOpen, PanelRightClose, PanelRightOpen } from "lucide-react";
import { isMarginKey, marginShown, marginToggleName, pickTab, storeMargin, withUnlinked } from "./marginChoice";

/*
 * The margin's frame (CONTEXT.md "Margin", ADR 0145), shared by the pages that
 * have one (a Day, a review, a Memory) so no App imports another's screens:
 * the choice kept on the device and `Ctrl+\` (`useMargin`), the desk's button
 * and column, the Sheet below the desk's width, and the page's foot. What the
 * margin holds is each page's own.
 */

/** Whether the margin is shown, whether it is a column here, and the toggle its button and `Ctrl+\` share. */
export interface Margin {
  shown: boolean;
  /** At the desk's width (from `lg`), where the margin is a column: below it, it is a Sheet and its column isn't drawn. */
  desk: boolean;
  toggle: () => void;
  /** `MarginButton`'s ref: the button is laid out exactly where the margin is a column, so its box answers `desk`. */
  buttonRef: (el: HTMLButtonElement | null) => void;
  /** The column's ref (`MarginColumn`): hidden with the focus in it, the margin leaves the focus on its button. */
  columnRef: (el: HTMLElement | null) => void;
}

/** Whether an element is laid out: `display: none` (a container query hiding it) leaves it no box. */
const laidOut = (el: Element | null) => !!el && el.getClientRects().length > 0;

/**
 * The margin's choice, kept on this device (shown until hidden), and `Ctrl+\`
 * (`⌘\` on a Mac) to show or hide it, wherever the focus is but a dialog. Below
 * the desk's width, where the margin is no column (its button hidden too), the
 * key does nothing, so the desk's choice stays as it was. Hiding it with the
 * focus inside leaves the focus on its button, not at the page's top.
 */
export function useMargin(): Margin {
  const [shown, setShown] = useState(() => marginShown(localStorage));
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [column, setColumn] = useState<HTMLElement | null>(null);
  const [desk, setDesk] = useState(false);
  const toggle = useCallback(() => {
    const next = !shown;
    storeMargin(localStorage, next);
    // Before the column goes, taking the focused element with it.
    if (!next && column?.contains(document.activeElement)) button?.focus();
    setShown(next);
  }, [shown, column, button]);
  // Laid out or not as the container query flips: a box appears or goes, and the observer sees its size change.
  useLayoutEffect(() => {
    setDesk(laidOut(button));
    if (!button || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setDesk(laidOut(button)));
    ro.observe(button);
    return () => ro.disconnect();
  }, [button]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isMarginKey(e) || !desk || (e.target instanceof HTMLElement && e.target.closest("[role='dialog']"))) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, desk]);
  return { shown, desk, toggle, buttonRef: setButton, columnRef: setColumn };
}

/** The count of names not linked, on a corner of the button opening a page's margin; nothing at none. */
export function UnlinkedBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return <span className="bg-primary text-primary-foreground text-2xs absolute -top-1 -right-1 min-w-4 rounded-full px-1 leading-4 tabular-nums">{count}</span>;
}

/**
 * At the desk (from `lg`, where the margin is a column), the button that
 * shows and hides it. Hidden, its badge counts the page's names not linked.
 * Below `lg` `MarginSheet` opens the margin instead.
 */
export function MarginButton({ margin, docId, index }: { margin: Margin; docId?: string; index: LinkIndex }) {
  // No Document (`docId` unset): no body to find names in, so none.
  const unlinked = useUnlinkedIn(index, docId ?? "").length;
  const count = margin.shown ? 0 : unlinked;
  return (
    <Tip label={`${marginToggleName(margin.shown, count)} (${chordLabel("Mod+\\")})`}>
      <Button ref={margin.buttonRef} size="icon-sm" variant="ghost" className="relative shrink-0 cq-max-lg:hidden" onClick={margin.toggle}>
        {margin.shown ? <PanelRightClose /> : <PanelRightOpen />}
        <UnlinkedBadge count={count} />
      </Button>
    </Tip>
  );
}

/** The margin's column at the desk: drawn while `Margin.shown && Margin.desk`, its ref `Margin.columnRef`. */
export function MarginColumn({ columnRef, children }: { columnRef?: Ref<HTMLElement>; children: ReactNode }) {
  return (
    <aside ref={columnRef} className="flex w-64 shrink-0 flex-col gap-5 overflow-y-auto border-l p-3 cq-max-lg:hidden" aria-label="Journal">
      {children}
    </aside>
  );
}

/**
 * Below the desk's width (a phone, a narrow Window), where the margin is no
 * column: one button (in the Phone dock on a phone) opening it as a bottom
 * Sheet, a tab for each of its `tabs`, each drawn by a `MarginPart` among the
 * `children`. Following a link in it closes it; `children` gets `close` for
 * what else follows (a day picked, an entry opened). Its badge counts the
 * page's names not linked. The tab picked stays while the page has it, else
 * the first is shown.
 */
export function MarginSheet<T extends string>({ tabs, count, children }: { tabs: readonly { value: T; label: string }[]; count: number; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<T | undefined>(undefined);
  const narrow = useNarrow();
  const values = tabs.map((t) => t.value);
  const tab = pickTab<T | undefined>(values, picked);
  const close = () => setOpen(false);
  return (
    <>
      {/* ui-allow: control-size — a thumb's 44 px when narrow; the kit's touch size isn't an icon size, so the Phone dock's line would stretch it full width, and the line zeroes its items' min-width, hence a width. It grows into the line's padding (-my-2), so the line stays as low as its other buttons and a short screen keeps the caret in sight. */}
      <Button size="icon" variant="ghost" className={cn("relative shrink-0 cq-lg:hidden", narrow && "-my-2 min-h-11 w-11")} onClick={() => setOpen(true)} aria-label={withUnlinked("Margin", count)}>
        <PanelBottomOpen />
        <UnlinkedBadge count={count} />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" aria-describedby={undefined} className="max-h-[80vh]">
          <SheetTitle>Margin</SheetTitle>
          <Tabs value={tab} onValueChange={(v) => setPicked(v as T)} className="min-h-0 flex-1">
            {/* Narrow, by the thumb at the Sheet's bottom; still first for the keyboard and a screen reader, so a tab leads into its part. */}
            <div className={cn("px-4", narrow && "order-last border-t py-2")}>
              {/* ui-allow: keep-tabs — the margin's parts stay in view on a phone, one tap each (ADR 0147). */}
              <TabsList keepTabs aria-label="Part of the margin" className="w-full">
                {tabs.map((t) => (
                  <TabsTrigger key={t.value} value={t.value}>
                    {t.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            {/* A link followed closes the Sheet; what follows otherwise (a calendar's day, a graph's node) calls `close` itself. */}
            <div className={cn("min-h-0 flex-1 overflow-y-auto px-4 pb-4", narrow && "pt-2")} onClickCapture={(e) => (e.target as HTMLElement).closest("a[href]") && close()}>
              {children(close)}
            </div>
          </Tabs>
        </SheetContent>
      </Sheet>
    </>
  );
}

/** One part of `MarginSheet`, under its tab `value`. */
export function MarginPart({ value, children }: { value: string; children: ReactNode }) {
  return <TabsContent value={value}>{children}</TabsContent>;
}

/** A page's foot (a Day's, a Memory's): a row of `FootLink`s under the body, its `className` adding to its own. */
export function MarginFoot({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className={cn("flex min-w-0 shrink-0 items-center justify-between gap-2 border-t px-2 py-1 cq-md:px-3", className)}>
      {children}
    </nav>
  );
}

/**
 * A link of a page's foot, named `name`, its arrow on its `side`: what it
 * shows (`children`) truncates with an ellipsis, the link shrinking with its
 * row (the kit Button keeps its width), and on a narrow page it is
 * 44 px to a thumb (ADR 0064).
 */
export function FootLink({ to, name, side, className, children }: { to: string; name: string; side?: "before" | "after"; className?: string; children: ReactNode }) {
  const narrow = useNarrow();
  return (
    <Button asChild size={narrow ? "touch" : "sm"} variant="ghost" className={cn("min-w-0 shrink", className)}>
      <Link to={to} aria-label={name}>
        {side === "before" && <ArrowLeft />}
        {children}
        {side === "after" && <ArrowRight />}
      </Link>
    </Button>
  );
}
