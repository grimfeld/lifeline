import { cn } from "@lifeline/ui";
import { Flame } from "lucide-react";

/**
 * A current Streak beside a Stat's name: drawn from two days on. Its text is the
 * bare number, under the title "Current streak" (the Demo spec reads it so).
 */
export function StreakFlame({ streak, color, small, className }: { streak: number; color: string; small?: boolean; className?: string }) {
  if (streak <= 1) return null;
  return (
    <span className={cn("flex shrink-0 items-center gap-0.5 text-xs", className)} title="Current streak" role="img" aria-label={`Current streak: ${streak} days`}>
      <Flame className={small ? "size-3" : "size-3.5"} style={{ color }} /> {streak}
    </span>
  );
}
