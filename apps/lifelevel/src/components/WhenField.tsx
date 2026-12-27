import { useState } from "react";
import { Button, DateTimeField, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Field, cn, nowMoment } from "@lifeline/ui";
import { setCompletionWhen } from "../data/repo";
import { momentValueOf, occurredAtOf } from "../domain/when";

/**
 * When a ledger row happened, as the row shows it, and where it is corrected
 * (ADR 0142): tapping it opens a dialog with the day and time, so the row keeps
 * its room. `name` says which row that is. A refusal shows under the field; the
 * stored moment stays.
 */
export function WhenField({ id, name, occurredAt, className }: { id: string; name: string; occurredAt: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const shown = new Date(occurredAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return (
    <>
      <Button type="button" variant="ghost" size="xs" className={cn("text-muted-foreground shrink-0 tabular-nums", className)} aria-label={`Change when, ${shown}`} onClick={() => setOpen(true)}>
        {shown}
      </Button>
      {/* Mounted while open, so it starts from the stored moment and no refusal outlives it. */}
      {open && <WhenDialog id={id} name={name} occurredAt={occurredAt} onClose={() => setOpen(false)} />}
    </>
  );
}

function WhenDialog({ id, name, occurredAt, onClose }: { id: string; name: string; occurredAt: string; onClose: () => void }) {
  const stored = momentValueOf(occurredAt);
  const [draft, setDraft] = useState(stored);
  const [refusal, setRefusal] = useState("");

  async function save() {
    const next = occurredAtOf(draft);
    // Unchanged: nothing to write (the stored instant keeps its seconds).
    if (!next || draft === stored) return onClose();
    try {
      await setCompletionWhen(id, next);
      onClose();
    } catch (err) {
      setRefusal(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Change when</DialogTitle>
          <DialogDescription className="min-w-0 truncate">{name}</DialogDescription>
        </DialogHeader>
        <Field label="When" error={refusal && <span role="alert">{refusal}</span>}>
          <DateTimeField
            aria-label="When"
            required
            value={draft}
            max={nowMoment()}
            onChange={(value) => {
              setDraft(value);
              setRefusal("");
            }}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
