import { cn } from "@lifeline/ui";
import { MOOD_STEPS, type MoodLevel } from "../domain/types";

/** The five moods as buttons, the day's own ringed. Shared by "Set mood…" and a Mood's Peek. */
export function MoodPicker({ current, onPick }: { current: MoodLevel | null; onPick: (level: MoodLevel) => void }) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {MOOD_STEPS.map((s) => (
        <button
          key={s.level}
          type="button"
          aria-label={s.label}
          aria-pressed={current === s.level}
          onClick={() => onPick(s.level)}
          className={cn("mood-tile focus-visible:ring-ring flex min-w-0 flex-col items-center gap-1 rounded-md border-2 py-3 text-2xl transition-all focus-visible:ring-2 focus-visible:outline-none", current === s.level ? "border-foreground" : "border-transparent hover:opacity-80")}
          style={{ backgroundColor: s.color }}
        >
          <span>{s.emoji}</span>
          <span className="mood-name text-2xs max-w-full truncate leading-none">{s.label}</span>
        </button>
      ))}
    </div>
  );
}
