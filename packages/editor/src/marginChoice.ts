import { isModShortcut } from "@lifeline/core";

/** Where this device keeps whether the margin is shown (CONTEXT.md "Margin"): one choice for a Day, a review and a Memory alike. */
const KEY = "lifeline.journal.margin";

type Kept = Pick<Storage, "getItem" | "setItem">;

/** Whether the margin is shown on this device: it is until hidden, and when the device keeps nothing. */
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

/** The tab the margin's Sheet shows: the one picked while the page has it, else its first. */
export function pickTab<T>(tabs: readonly T[], picked: T): T {
  return tabs.includes(picked) ? picked : tabs[0]!;
}

/** A button's name counting the page's names not linked (the Margin, Show margin and Links buttons): the name alone when none is left. */
export function withUnlinked(name: string, unlinked: number): string {
  return unlinked ? `${name}, ${unlinked} unlinked` : name;
}

/** The name of the button showing and hiding the margin at the desk; hidden, it counts the page's names not linked. */
export function marginToggleName(shown: boolean, unlinked: number): string {
  return shown ? "Hide margin" : withUnlinked("Show margin", unlinked);
}
