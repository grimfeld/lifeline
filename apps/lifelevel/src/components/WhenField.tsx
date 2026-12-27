import { useState } from "react";
import { Button, DateTimeField, Field, Popover, PopoverContent, PopoverTrigger, cn, nowMoment } from "@lifeline/ui";
import { setCompletionWhen } from "../data/repo";
import { momentValueOf, occurredAtOf } from "../domain/when";

/**
 * When a ledger row happened, corrected where it is shown (ADR 0142): the date
 * and time are a button that opens both over the row, so the row keeps its
 * room. A picked day or time is written at once through the App's operation;
 * a refusal shows under the field, which keeps the stored moment.
 */
export function WhenField({ id, occurredAt, className }: { id: string; occurredAt: string; className?: string }) {
  // A refusal holds only while the moment it was about is still the stored one.
  const [refusal, setRefusal] = useState<{ message: string; occurredAt: string } | null>(null);
  const error = refusal?.occurredAt === occurredAt ? refusal.message : "";
  const shown = new Date(occurredAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

  async function correct(value: string) {
    const next = occurredAtOf(value);
    if (!next) return;
    try {
      await setCompletionWhen(id, next);
      setRefusal(null);
    } catch (err) {
      setRefusal({ message: err instanceof Error ? err.message : String(err), occurredAt });
    }
  }

  return (
    <Popover onOpenChange={(open) => !open && setRefusal(null)}>
      <PopoverTrigger asChild>
        <Button type="button" size="xs" variant="ghost" className={cn("shrink-0 px-1 font-normal tabular-nums underline decoration-dotted underline-offset-4", className)} aria-label={`When, ${shown}`}>
          {shown}
        </Button>
      </PopoverTrigger>
      {/* Escape closes these, not the dialog under them. */}
      <PopoverContent className="w-[min(22rem,calc(100vw-1rem))]" align="end" aria-label="When it happened" onEscapeKeyDown={(e) => e.stopPropagation()}>
        <Field label="When it happened" error={error && <span role="alert">{error}</span>}>
          <DateTimeField aria-label="Day" required value={momentValueOf(occurredAt)} max={nowMoment()} onChange={(value) => void correct(value)} />
        </Field>
      </PopoverContent>
    </Popover>
  );
}
