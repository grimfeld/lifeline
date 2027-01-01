import { useEffect, useState } from "react";
import { useLiveQuery, type CommandDialogProps } from "@lifeline/core";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, useNarrow } from "@lifeline/ui";
import { Plus } from "lucide-react";
import { allAccounts } from "../data/repo";
import { AccountEditorDialog } from "./AccountEditorDialog";
import { ImportDialog } from "./ImportDialog";

/** The Import statement flow (spec #952): which Account first, then today's Import on it. Mount it while open. */
export function ImportStatementDialog({ open, onOpenChange, onCloseAutoFocus }: CommandDialogProps & { onCloseAutoFocus?: (e: Event) => void }) {
  return open ? <Flow onOpenChange={onOpenChange} onCloseAutoFocus={onCloseAutoFocus} /> : null;
}

/** One run of the flow: unmounted on close, so the next starts at the Account step again. */
function Flow({ onOpenChange, onCloseAutoFocus }: { onOpenChange: (open: boolean) => void; onCloseAutoFocus?: (e: Event) => void }) {
  /** What had the focus as the flow began: Import's own opener, a row of the step, is gone by the time it closes. */
  const [opener] = useState(() => document.activeElement);
  function returnFocus(e: Event) {
    onCloseAutoFocus?.(e);
    if (e.defaultPrevented || !(opener instanceof HTMLElement) || !opener.isConnected) return;
    e.preventDefault();
    opener.focus({ preventScroll: true });
  }
  // Undefined until read: an empty list means there is no Account, not that they are still loading.
  const accounts = useLiveQuery(allAccounts);
  const [chosen, setChosen] = useState("");
  const [adding, setAdding] = useState(false);
  const narrow = useNarrow();
  const offered = (accounts ?? []).filter((a) => !a.archived).sort((a, b) => a.title.localeCompare(b.title));
  /**
   * The only Account there is: nothing to ask. Kept once taken, so another one arriving under Import doesn't bring the question back.
   * The one being added here is taken once its dialog has closed.
   */
  const only = offered.length === 1 && !adding ? offered[0]!.id : "";
  useEffect(() => {
    if (only) setChosen((c) => c || only);
  }, [only]);
  if (!accounts || (only && !chosen)) return null;
  const account = accounts.find((a) => a.id === chosen);
  if (account) return <ImportDialog open onOpenChange={onOpenChange} account={account} onCloseAutoFocus={returnFocus} />;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto" showCloseButton={false} onCloseAutoFocus={(e) => (chosen ? e.preventDefault() : returnFocus(e))}>
        <DialogHeader>
          <DialogTitle>Import statement</DialogTitle>
          <DialogDescription>{offered.length ? "Which Account is the statement from?" : "A statement goes into an Account, and there is none yet. Add one to import into."}</DialogDescription>
        </DialogHeader>
        <ul className="grid min-w-0 gap-2">
          {offered.map((a) => (
            <li key={a.id} className="min-w-0">
              <button type="button" className="hover:bg-accent focus-visible:ring-ring/(--focus-share) flex min-h-9 w-full items-center rounded-lg border px-3 py-2 text-left outline-none focus-visible:ring-3 cq-max-md:min-h-11" onClick={() => setChosen(a.id)}>
                <span className="min-w-0 wrap-anywhere">{a.title}</span>
              </button>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" size={narrow ? "touch" : "default"} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {offered.length === 0 && (
            <Button size={narrow ? "touch" : "default"} onClick={() => setAdding(true)}>
              <Plus /> New account
            </Button>
          )}
        </DialogFooter>
        <AccountEditorDialog open={adding} onOpenChange={setAdding} />
      </DialogContent>
    </Dialog>
  );
}
