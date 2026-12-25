import { cn } from "@lifeline/ui";
import { Check } from "lucide-react";

/** "Daily quota met", a tick and words so colour isn't the only sign; `compact` leaves the words to screen readers. */
export function QuotaMet({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn("text-success inline-flex shrink-0 items-center gap-1 font-medium", className)}>
      <Check className="size-3.5" aria-hidden />
      <span className={cn(compact && "sr-only")}>Daily quota met</span>
    </span>
  );
}
