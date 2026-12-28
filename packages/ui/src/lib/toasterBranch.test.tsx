// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { Toaster } from "../components/ui/sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "../components/ui/sheet";
import { toastWithUndo } from "./toastWithUndo";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => toast.dismiss());
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
});

const settle = (ms = 20) => act(() => new Promise((r) => setTimeout(r, ms)));
async function until(check: () => boolean, ms = 2000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return true;
    await settle();
  }
  return check();
}

const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.trim() === name);
const inToaster = () => !!document.activeElement?.closest("section[aria-live]");

const MODALS: [string, (children: ReactNode) => ReactNode][] = [
  [
    "a kit Dialog (a palette dialog)",
    (children) => (
      <Dialog open>
        <DialogContent>
          <DialogTitle>Complete a chore</DialogTitle>
          <DialogDescription>A dialog</DialogDescription>
          {children}
        </DialogContent>
      </Dialog>
    ),
  ],
  [
    "a kit Sheet (the Peek)",
    (children) => (
      <Sheet open>
        <SheetContent aria-describedby={undefined}>
          <SheetTitle>Water the plants</SheetTitle>
          {children}
        </SheetContent>
      </Sheet>
    ),
  ],
];

for (const [name, modal] of MODALS) {
  it(`over ${name}, the keyboard reaches a toast's Undo, and the trap still holds for the page`, async () => {
    const outside = document.body.appendChild(Object.assign(document.createElement("button"), { textContent: "On the page" }));
    act(() =>
      root.render(
        <>
          {modal(<button>Remove</button>)}
          <Toaster />
        </>,
      ),
    );
    expect(await until(() => !!button("Remove"))).toBe(true);
    act(() => button("Remove")!.focus());
    act(() => toastWithUndo("Water the plants: the tick of Tue 3 Mar removed", () => {}));
    expect(await until(() => !!button("Undo"))).toBe(true);

    // Sonner's hotkey (Alt+T) moves focus to the toasts: the modal lets it stay there.
    await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "t", code: "KeyT", altKey: true, bubbles: true })));
    await settle();
    expect(inToaster()).toBe(true);
    // Tab on to the toast's Undo: it keeps focus.
    act(() => button("Undo")!.focus());
    await settle();
    expect(document.activeElement).toBe(button("Undo"));

    // Anything else outside the modal is still refused focus.
    act(() => outside.focus());
    await settle();
    expect(document.activeElement).not.toBe(outside);
  });
}
