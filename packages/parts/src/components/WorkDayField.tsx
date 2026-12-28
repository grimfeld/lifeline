import { useState } from "react";
import { todayStr, type DateStr } from "@lifeline/core";
import { DatePicker, Field, useNarrow } from "@lifeline/ui";
import { WORK_DAY_LABEL, workDayApplies, type WorkDay, type WorkDaysShown } from "../days";
import type { HistoryDay } from "./WorkPage";

/**
 * A work's day that can be corrected (ADR 0142): Started, Finished or
 * Acquired, on the Work page's History and in the work's Peek. Tapping it
 * opens the kit's calendar (ADR 0087), days after today disabled; picking a
 * day, or Clear, hands it at once to `onCorrect`, the owning App's operation.
 * When that refuses (throws), its message shows under the field, announced to
 * a screen reader, and the field keeps showing the stored day. Empty, it reads
 * a muted "No date".
 *
 * A refusal holds only while what it judged holds: the stored day and
 * `judgedAgainst` (the work and its other days), so a stale message never
 * stays once another work shows or the other day has moved.
 *
 * A kit `Field`: the picker is named by `label` and the day it shows
 * ("Finished, Tue 3 Nov 2026"). In a narrow container (a phone) it shows the
 * day without its weekday ("3 Nov 2026"), so History's and the Peek's two
 * columns keep the whole day, year included. `showLabel` draws the label above it, as a
 * Peek's Fields have theirs; History hides it, its own `<dt>` names the day.
 * The finish sheet and the stars step after "Mark watched…" show a finish's
 * day with it too, `required`, and a Project's and a Milestone's days on their
 * own screens.
 */
export function WorkDayField({
  label,
  value,
  onCorrect,
  judgedAgainst = "",
  showLabel = false,
  required = false,
}: {
  label: string;
  value: DateStr;
  onCorrect: (day: DateStr) => unknown;
  judgedAgainst?: string;
  showLabel?: boolean;
  /** A day that can't be emptied (a finish's, a Project's): no Clear. */
  required?: boolean;
}) {
  const narrow = useNarrow();
  const [refusal, setRefusal] = useState<{ message: string; value: DateStr; against: string } | null>(null);
  const error = refusal && refusal.value === value && refusal.against === judgedAgainst ? refusal.message : "";
  const pick = async (day: DateStr) => {
    try {
      await onCorrect(day);
      setRefusal(null);
    } catch (err) {
      setRefusal({ message: err instanceof Error ? err.message : String(err), value, against: judgedAgainst });
    }
  };
  return (
    <Field label={label} hideLabel={!showLabel} error={error && <span role="alert">{error}</span>} className="min-w-0 gap-1">
      <DatePicker aria-label={label} value={value} required={required} placeholder="No date" weekday={!narrow} max={todayStr()} onChange={(day) => void pick(day)} />
    </Field>
  );
}

/**
 * A work's days in its Peek (ADR 0142): of `days`, those History would show
 * (`workDayApplies`), each a labelled `WorkDayField` handed to the App's
 * operation. Draws nothing when none applies.
 */
export function WorkPeekDays<F extends WorkDay>({
  work,
  days,
  onCorrect,
}: {
  work: WorkDaysShown & { id: string };
  days: readonly F[];
  onCorrect: (field: F, day: DateStr) => unknown;
}) {
  const shown = days.filter((field) => workDayApplies(work, field));
  if (shown.length === 0) return null;
  const judgedAgainst = [work.id, ...shown.map((field) => work[field] ?? "")].join(" ");
  return (
    <div className="grid grid-cols-2 items-start gap-2">
      {shown.map((field) => (
        // Keyed by the work too: a refusal stays with the work it was about.
        <WorkDayField
          key={`${work.id}-${field}`}
          showLabel
          label={WORK_DAY_LABEL[field]}
          value={work[field] ?? ""}
          judgedAgainst={judgedAgainst}
          onCorrect={(day) => onCorrect(field, day)}
        />
      ))}
    </div>
  );
}

/**
 * A work's days in its Work page's History (ADR 0142), as `WorkPeekDays` shows
 * them in its Peek: of `days`, in that order, those that apply
 * (`workDayApplies`), each corrected through the App's operation.
 */
export function workHistoryDays<F extends WorkDay>(work: WorkDaysShown, days: readonly F[], correct: (field: F, day: DateStr) => unknown): HistoryDay[] {
  return days.filter((field) => workDayApplies(work, field)).map((field) => ({ label: WORK_DAY_LABEL[field], value: work[field] ?? "", correct: (day: string) => correct(field, day) }));
}
