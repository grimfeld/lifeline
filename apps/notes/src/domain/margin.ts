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

/** The margin's parts, each a tab of its Sheet below the desk's width (CONTEXT.md "Margin"). */
export type MarginTab = "links" | "calendar" | "reviews" | "on-this-day";

/** The tabs of the margin's Sheet, in the margin's order; a date with no Day has no Links, there being nothing to link from. */
export function marginTabs(hasDay: boolean): MarginTab[] {
  return hasDay ? ["links", "calendar", "reviews", "on-this-day"] : ["calendar", "reviews", "on-this-day"];
}

/** The tab the Sheet shows: the one picked while the date has it, else the first (Links falls back to Calendar on a date with no Day). */
export function marginTab(hasDay: boolean, picked: MarginTab): MarginTab {
  const tabs = marginTabs(hasDay);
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
