import { useId, useState } from "react";
import { todayStr, type DateStr } from "@lifeline/core";
import { DatePicker, Label } from "@lifeline/ui";
import { WORK_DAY_LABEL, workDayApplies, type WorkDay, type WorkDays } from "../days";

/**
 * A work's day that can be corrected (ADR 0142): Started, Finished or
 * Acquired, on the Work page's History and in the work's Peek. Tapping it
 * opens the kit's calendar (ADR 0087), days after today disabled; picking a
 * day, or Clear, hands it at once to `onCorrect`, the owning App's operation.
 * When that refuses (throws), its message shows under the field and the field
 * keeps showing the stored day. Empty, it reads a muted "No date".
 *
 * The picker is named by `label` and the day it shows ("Finished, Tue 3 Nov
 * 2026"). `showLabel` draws the label above it, as a Peek's Fields have theirs;
 * History leaves it out, its own `<dt>` names the day.
 */
export function WorkDayField({
  label,
  value,
  onCorrect,
  showLabel = false,
}: {
  label: string;
  value: DateStr;
  onCorrect: (day: DateStr) => unknown;
  showLabel?: boolean;
}) {
  const id = useId();
  const [error, setError] = useState("");
  const pick = async (day: DateStr) => {
    try {
      await onCorrect(day);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };
  return (
    <div className="grid min-w-0 gap-1">
      {showLabel && <Label htmlFor={id}>{label}</Label>}
      <DatePicker
        id={id}
        aria-label={label}
        aria-describedby={error ? `${id}-error` : undefined}
        aria-invalid={error ? true : undefined}
        value={value}
        max={todayStr()}
        onChange={(day) => void pick(day)}
      />
      {error && (
        <p id={`${id}-error`} className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * A work's days in its Peek (ADR 0142): of `days`, those History would show
 * (`workDayApplies`), each a labelled `WorkDayField` handed to the App's
 * operation. `acquisition` only for a medium that keeps one. Draws nothing
 * when none applies.
 */
export function WorkPeekDays<F extends WorkDay>({
  work,
  days,
  acquisition,
  onCorrect,
}: {
  work: WorkDays & { id: string; engagement: string };
  days: readonly F[];
  acquisition?: string;
  onCorrect: (field: F, day: DateStr) => unknown;
}) {
  const shown = days.filter((field) => workDayApplies(work, field, acquisition));
  if (shown.length === 0) return null;
  return (
    <div className="grid grid-cols-2 items-start gap-2">
      {shown.map((field) => (
        // Keyed by the work too: a refusal stays with the work it was about.
        <WorkDayField key={`${work.id}-${field}`} showLabel label={WORK_DAY_LABEL[field]} value={work[field] ?? ""} onCorrect={(day) => onCorrect(field, day)} />
      ))}
    </div>
  );
}
