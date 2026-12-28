import { useState } from "react";
import { nowClock, todayStr } from "@lifeline/core";
import { Button, DatePicker, DateTimeField, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Field, nowMoment } from "@lifeline/ui";
import { dayKey, noonOf } from "../domain/aggregate";
import type { Entry, Stat } from "../domain/types";
import { changeEntryWhen } from "../data/repo";

/**
 * When an Entry happened, as its row in the Stat's page shows it, and where it
 * is corrected (ADR 0142): tapping it opens a dialog with the day alone for a
 * yes/no Stat, the day and time otherwise. `name` says which Entry that is.
 */
export function EntryWhen({ stat, entry, name }: { stat: Stat; entry: Entry; name: string }) {
  const [open, setOpen] = useState(false);
  const at = new Date(entry.ts);
  const text = stat.kind === "boolean" ? at.toLocaleDateString() : at.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return (
    <>
      <Button variant="ghost" size="xs" className="text-muted-foreground" aria-label={`Change when, ${text}`} onClick={() => setOpen(true)}>
        {text}
      </Button>
      {/* Mounted while open, so it starts from the stored moment and no refusal outlives it. */}
      {open && <EntryWhenDialog stat={stat} entry={entry} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

function EntryWhenDialog({ stat, entry, name, onClose }: { stat: Stat; entry: Entry; name: string; onClose: () => void }) {
  const dayOnly = stat.kind === "boolean";
  const at = new Date(entry.ts);
  const stored = dayOnly ? dayKey(at) : `${dayKey(at)}T${nowClock(at)}`;
  const [draft, setDraft] = useState(stored);
  const [refusal, setRefusal] = useState("");
  const change = (value: string) => {
    setDraft(value);
    setRefusal("");
  };
  const save = async () => {
    // Unchanged: nothing to write (the stored instant keeps its seconds).
    if (draft === stored) return onClose();
    try {
      await changeEntryWhen(entry.id, dayOnly ? noonOf(draft) : new Date(draft).toISOString());
      onClose();
    } catch (err) {
      setRefusal(err instanceof Error ? err.message : String(err));
    }
  };
  const label = dayOnly ? "Day" : "When";
  const error = refusal && <span role="alert">{refusal}</span>;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Change when</DialogTitle>
          <DialogDescription className="min-w-0 break-words">{name}</DialogDescription>
        </DialogHeader>
        <Field label={label} error={error}>
          {dayOnly ? (
            <DatePicker aria-label={label} required value={draft} max={todayStr()} onChange={change} />
          ) : (
            <DateTimeField aria-label={label} required value={draft} max={nowMoment()} onChange={change} />
          )}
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
