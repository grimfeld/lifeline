import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { usePhone } from "../components/ui/phone-dock";
import { cn } from "./utils";

/** What is typed in: its keys are its own. */
const TYPING = "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='combobox'], [role='listbox']";
/** A dialog (the palette and the Peek are ones) or a menu, open anywhere: Radix unmounts a closed one, after its way out. */
const OVERLAY = "[role='dialog']:not([data-state='closed']), [role='alertdialog']:not([data-state='closed']), [role='menu']:not([data-state='closed'])";
/** What Enter presses by itself. */
const PRESSABLE = "button, a[href], summary, [role='button'], [role='link'], [role='tab'], [role='checkbox'], [role='radio'], [role='switch'], [role='option']";

/**
 * Whether a key pressed bare is `page`'s to take. Only while the keyboard
 * focus is inside the page (WCAG 2.2 SC 2.1.4: a key of one character acts
 * only on the component with focus), so a page that has keys moves focus into
 * itself when it shows. Even then, not when:
 * - something else took it, or it repeats because it is held down;
 * - Ctrl, Alt or Cmd is held;
 * - it is typed in a field;
 * - a dialog, a menu or the palette is open;
 * - the page's Window is not the front one, is covered by a maximised one or
 *   is under a full-screen page (ADR 0133: the shell marks the front Window
 *   `data-front` and makes what is out of reach `inert`);
 * - it is Enter on a button or a link, which presses that and nothing else.
 */
function pageMayTakeKey(e: KeyboardEvent, page: Element): boolean {
  if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return false;
  const target = e.target instanceof Element ? e.target : null;
  if (!target || !page.contains(target)) return false;
  if (target.closest(TYPING) || page.ownerDocument.querySelector(OVERLAY)) return false;
  if (outOfReach(page)) return false;
  return !(e.key === "Enter" && target.closest(PRESSABLE));
}

/** Whether `page`'s Window is not the front one, is covered or is under a full-screen page (ADR 0133). */
function outOfReach(page: Element): boolean {
  return !!(page.closest("[inert]") || page.closest("[data-window]:not([data-front])"));
}

/**
 * Whether `page` may take the keyboard focus by itself, as a page with keys
 * does when what they act on shows up: only when nothing else holds it. So
 * when focus is on the page body, or elsewhere in the page's own Window (its
 * places) but not in a field; never when a dialog, a menu or the palette is
 * open, or the page's Window is out of reach (`pageMayTakeKey`'s rules).
 */
export function pageMayTakeFocus(page: Element): boolean {
  const doc = page.ownerDocument;
  if (outOfReach(page) || doc.querySelector(OVERLAY)) return false;
  const held = doc.activeElement;
  if (!held || held === doc.body) return true;
  return !!page.closest("[data-window]")?.contains(held) && !held.closest(TYPING);
}

/**
 * A page's own keys, pressed bare (Categorize's Enter, 1 to 9 and S), while
 * the keyboard focus is inside `page`. Desk only: on a phone nothing listens. `onKey` is asked only when the key is the
 * page's to take (`pageMayTakeKey`); it does what the key asks and answers
 * whether it did, which keeps the browser off it.
 */
export function usePageKeys(page: RefObject<Element | null>, onKey: (e: KeyboardEvent) => boolean): void {
  const phone = usePhone();
  // The listener is added once; it reads the latest handler through this.
  const latest = useRef(onKey);
  useLayoutEffect(() => {
    latest.current = onKey;
  });
  useEffect(() => {
    if (phone) return;
    const listen = (e: KeyboardEvent) => {
      if (page.current && pageMayTakeKey(e, page.current) && latest.current(e)) e.preventDefault();
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [phone, page]);
}

/** The key that does what a control does, shown inside it: on a desk only, and the control says it itself (`aria-keyshortcuts`). */
export function KeyHint({ children, className }: { children: string; className?: string }) {
  return (
    <kbd aria-hidden className={cn("shrink-0 rounded-[calc(var(--radius)*0.4)] border border-current px-1.5 py-0.5 font-mono text-xs", className)}>
      {children}
    </kbd>
  );
}
