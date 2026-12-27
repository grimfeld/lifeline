import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { useNarrow } from "../components/ui/content-container";
import { dayValueOf } from "../components/ui/date-value";
import { DatePickerPanel, focusCalendarDay } from "../components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../components/ui/dialog";

/**
 * What an Another day toast corrects: the thing's title (the dialog names it),
 * the day it was stamped with (`YYYY-MM-DD`, the calendar opens on it) and the
 * owning App's operation, which sets another day and throws to refuse one.
 */
export interface AnotherDay {
  title: string;
  day: string;
  correct: (day: string) => unknown;
}

/** What the dialog is asked for, and where focus was before the toast's button: it goes back there on close, the button being gone. */
interface Asked extends AnotherDay {
  returnTo: HTMLElement | null;
}

// The one dialog the Toaster hosts: a toast is gone by the time its dialog is in use.
let asked: Asked | null = null;
const listeners = new Set<() => void>();
function ask(next: Asked | null) {
  asked = next;
  for (const l of listeners) l();
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

/**
 * A success toast whose action is **Another day**: something just stamped
 * today (a finish) can be put on an earlier day right after. The action opens
 * a small dialog with the kit's calendar (days after today disabled); picking
 * a day hands it at once to `correct` (ADR 0087, no Save) and closes it, and a
 * refusal shows as an error toast, the dialog staying to pick again. The
 * dialog is drawn by the kit's `Toaster`.
 */
export function toastWithAnotherDay(message: string, what: AnotherDay): void {
  let returnTo: HTMLElement | null = null;
  const id = toast.success(message, {
    action: (
      <AnotherDayButton
        onFocusFrom={(from) => (returnTo = from)}
        onPress={() => {
          toast.dismiss(id);
          ask({ ...what, returnTo });
        }}
      />
    ),
  });
}

/** The toast's action: touch sized in a narrow container (a phone). `onFocusFrom` hears what had focus before it. */
function AnotherDayButton({ onPress, onFocusFrom }: { onPress: () => void; onFocusFrom: (from: HTMLElement | null) => void }) {
  const narrow = useNarrow();
  return (
    <Button
      type="button"
      size={narrow ? "touch" : "xs"}
      className="ml-auto shrink-0"
      onFocus={(e) => onFocusFrom(e.relatedTarget instanceof HTMLElement ? e.relatedTarget : null)}
      onClick={onPress}
    >
      Another day
    </Button>
  );
}

/** Where the Another day dialog draws, inside the kit's `Toaster`. */
export function AnotherDayHost() {
  const what = useSyncExternalStore(subscribe, () => asked, () => null);
  if (!what) return null;
  return <AnotherDayDialog key={`${what.title}-${what.day}`} what={what} onClose={() => ask(null)} />;
}

function AnotherDayDialog({ what, onClose }: { what: Asked; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const pick = async (day: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await what.correct(day);
      onClose();
    } catch (e) {
      toast.error((e as Error).message || "That day couldn't be set.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          focusCalendarDay(e.currentTarget as HTMLElement);
        }}
        onCloseAutoFocus={(e) => {
          // The toast's button is gone: back to where focus was before it, when that is still in the page.
          if (!what.returnTo?.isConnected) return;
          e.preventDefault();
          what.returnTo.focus({ preventScroll: true });
        }}
      >
        <DialogHeader className="min-w-0 pr-8">
          <DialogTitle>Another day</DialogTitle>
          <DialogDescription className="wrap-anywhere">{what.title}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-center">
          <DatePickerPanel value={what.day} required max={dayValueOf(new Date())} onPick={(day) => void pick(day)} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
