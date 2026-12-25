import { useEffect, useMemo, useState } from "react";
import { Button, Checkbox, DatePicker, DateTimeField, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Input, Label, nowMoment, toast } from "@lifeline/ui";
import { initialMoment, initialNumber, initialText, todayStr } from "@lifeline/core";
import type { Entry, Stat } from "../domain/types";
import { checklist, noonOf } from "../domain/aggregate";
import { addEntry, logAmount, uncollectItem } from "../data/repo";

/**
 * Log (or mark) an entry. Backdating is allowed: `ts` is when it happened.
 * A Collection with preset items is a checklist instead: ticking logs the item
 * at "When", unticking deletes its entries (the item stays on the list).
 */
export function AddEntryDialog({
  open,
  onOpenChange,
  stat,
  entries,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stat: Stat;
  /** This stat's entries — for what a checklist shows as ticked. */
  entries: Entry[];
  /** The palette's inline line (CommandDialogProps.initial): the value, item and moment it understood. */
  initial?: Record<string, unknown>;
}) {
  const [value, setValue] = useState("");
  const [item, setItem] = useState("");
  const [when, setWhen] = useState(nowMoment());
  const [day, setDay] = useState(todayStr());
  const [busy, setBusy] = useState<string | null>(null);
  const isChecklist = stat.kind === "collection" && stat.items.length > 0;
  const rows = useMemo(() => (isChecklist ? checklist(stat.items, entries) : []), [isChecklist, stat.items, entries]);

  useEffect(() => {
    if (!open) return;
    const typed = initialNumber(initial, "value");
    setValue(typed !== undefined ? String(typed) : stat.kind === "additive" && stat.defaultIncrement ? String(stat.defaultIncrement) : "");
    setItem(initialText(initial, "item"));
    setWhen(initialMoment(initial) ?? nowMoment());
    setDay(initialText(initial, "date") || todayStr());
  }, [open, stat, initial]);

  async function toggle(name: string, collected: boolean) {
    if (busy) return;
    setBusy(name);
    try {
      if (collected) await uncollectItem(stat.id, name);
      else await addEntry({ statId: stat.id, value: 1, item: name, ts: new Date(when).toISOString() });
    } finally {
      setBusy(null);
    }
  }

  async function submit() {
    if (stat.kind === "boolean") {
      await addEntry({ statId: stat.id, value: 1, ts: noonOf(day) });
      toast.success(`${stat.title} marked for ${day}`);
    } else if (stat.kind === "collection") {
      if (!item.trim()) return void toast.error("Name the item");
      await addEntry({ statId: stat.id, value: 1, item: item.trim(), ts: new Date(when).toISOString() });
      toast.success(`${item.trim()} added to ${stat.title}`);
    } else {
      const v = Number(value);
      if (!value.trim() || Number.isNaN(v)) return void toast.error("Enter a number");
      const quotaMessage = await logAmount(stat, v, new Date(when).toISOString());
      toast.success(quotaMessage ?? `${stat.title}: ${v}${stat.unit ? ` ${stat.unit}` : ""} logged`);
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {stat.kind === "boolean" ? "Mark" : "Log"} {stat.title}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          {stat.kind === "boolean" ? (
            <div className="grid gap-2">
              <Label htmlFor="entry-day">Day</Label>
              <DatePicker id="entry-day" required value={day} max={todayStr()} onChange={setDay} />
            </div>
          ) : (
            <>
              {isChecklist ? (
                <ul className="-mx-1 grid max-h-[50vh] gap-0.5 overflow-y-auto">
                  {rows.map((r) => {
                    const collected = r.collectedAt !== null;
                    const id = `entry-check-${r.name}`;
                    return (
                      <li key={r.name} className="hover:bg-accent/50 flex items-center gap-3 rounded-md px-1 py-1.5">
                        <Checkbox id={id} checked={collected} disabled={busy === r.name} onCheckedChange={() => void toggle(r.name, collected)} />
                        <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer text-sm">
                          {r.name}
                          {!r.listed && <span className="text-muted-foreground ml-1 text-xs">(not on the list)</span>}
                        </label>
                        {r.collectedAt && <span className="text-muted-foreground shrink-0 text-xs">{new Date(r.collectedAt).toLocaleDateString()}</span>}
                      </li>
                    );
                  })}
                </ul>
              ) : stat.kind === "collection" ? (
                <div className="grid gap-2">
                  <Label htmlFor="entry-item">Item</Label>
                  <Input id="entry-item" autoComplete="off" value={item} autoFocus onChange={(e) => setItem(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void submit()} />
                </div>
              ) : (
                <div className="grid gap-2">
                  <Label htmlFor="entry-value">
                    {stat.kind === "measurement" ? "Reading" : "Amount"}
                    {stat.unit ? ` (${stat.unit})` : ""}
                  </Label>
                  <Input id="entry-value" type="number" step="any" inputMode="decimal" value={value} autoFocus onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void submit()} />
                </div>
              )}
              <div className="grid gap-2">
                <Label htmlFor="entry-when">{isChecklist ? "Ticked items are logged at" : "When"}</Label>
                <DateTimeField id="entry-when" required value={when} onChange={setWhen} />
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          {isChecklist ? (
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={() => void submit()}>{stat.kind === "boolean" ? "Mark" : "Log"}</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
