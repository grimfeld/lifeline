import { isModShortcut } from "@lifeline/core";

/** Where this device keeps whether the Journal's margin is shown (CONTEXT.md "Margin"). */
const KEY = "lifeline.journal.margin";

type Kept = Pick<Storage, "getItem" | "setItem">;

/** Whether the margin beside a Day is shown on this device: it is until hidden, and when the device keeps nothing. */
export function marginShown(storage: Kept): boolean {
  try {
    return storage.getItem(KEY) !== "hidden";
  } catch {
    return true;
  }
}

/** Keeps the margin's choice on this device; a device that refuses keeps nothing, and the margin shows next time. */
export function storeMargin(storage: Kept, shown: boolean): void {
  try {
    storage.setItem(KEY, shown ? "shown" : "hidden");
  } catch {
    // Storage refused (private mode, quota): the choice lasts this visit only.
  }
}

/** `Ctrl+\` (`⌘\` on a Mac), which shows and hides the margin, as its button does. */
export function isMarginKey(e: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "defaultPrevented">, apple?: boolean): boolean {
  return isModShortcut(e, "\\", apple);
}

/** The margin's parts, each a tab of its Sheet below the desk's width (CONTEXT.md "Margin"); Reports are a review's alone (ADR 0148). */
export type MarginTab = "links" | "calendar" | "reviews" | "on-this-day" | "reports";

/** What the margin sits beside: a Day, or a review (a Week, Month, Quarter or Year, ADR 0148). */
export type MarginOf = "day" | "period";

/**
 * The tabs of the margin's Sheet, in the margin's order: Links while there is
 * a Document to link from (a written Day, a started review), the calendar,
 * Reviews, On this day, and beside a review its Reports last.
 */
export function marginTabs(hasDoc: boolean, of: MarginOf = "day"): MarginTab[] {
  const tabs: MarginTab[] = hasDoc ? ["links", "calendar", "reviews", "on-this-day"] : ["calendar", "reviews", "on-this-day"];
  return of === "period" ? [...tabs, "reports"] : tabs;
}

/** The tab the Sheet shows: the one picked while the page has it, else the first (Links falls back to Calendar with no Document). */
export function marginTab(hasDoc: boolean, picked: MarginTab, of: MarginOf = "day"): MarginTab {
  const tabs = marginTabs(hasDoc, of);
  return tabs.includes(picked) ? picked : tabs[0]!;
}

/** A button's name counting the Day's names not linked (the Margin, Show margin and Links buttons): the name alone when none is left. */
export function withUnlinked(name: string, unlinked: number): string {
  return unlinked ? `${name}, ${unlinked} unlinked` : name;
}

/** The name of the button showing and hiding the margin at the desk; hidden, it counts the Day's names not linked. */
export function marginToggleName(shown: boolean, unlinked: number): string {
  return shown ? "Hide margin" : withUnlinked("Show margin", unlinked);
}
