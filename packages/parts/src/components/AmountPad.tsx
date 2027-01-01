import type { ReactNode, Ref } from "react";
import { Delete } from "lucide-react";
import { Button, cn } from "@lifeline/ui";
import type { PadKey } from "../pad";

/** The keys, in a till's order: 1 2 3 on top, then 00 0 and rub out. */
const KEYS: PadKey[] = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "back"];

/**
 * The pad an amount is keyed on (spec #948): the amount so far, whatever the
 * page puts under it (`children`: what it was for, the day), then the keys.
 * It holds no amount of its own: the page keeps it (`usePadAmount`) and says
 * how it reads (`format`, the page's currency), so a keyboard can work the
 * same amount. Colours are the pad's tokens (`bg-pad`, `bg-pad-key`), and what the
 * page puts under the amount takes the pad's muted ink, control edge and focus ring.
 * `amountRef` is the amount, focusable by the page (not by Tab): where focus
 * goes once an amount is used, to key the next. `dense` packs it closer
 * (the keys stay 44 px), for a phone where the page has little height.
 */
export function AmountPad({ cents, onPress, format, amountRef, dense = false, children, className }: { cents: number; onPress: (key: PadKey) => void; format: (cents: number) => string; amountRef?: Ref<HTMLOutputElement>; dense?: boolean; children?: ReactNode; className?: string }) {
  return (
    <div data-pad className={cn("bg-pad text-pad-foreground [--input:var(--pad-input)] [--muted-foreground:var(--pad-muted-foreground)] [--ring:var(--pad-ring)] grid min-w-0 gap-2 rounded-lg border", dense ? "p-2" : "p-3", className)}>
      <output ref={amountRef} tabIndex={-1} data-pad-amount aria-label="Amount" className="focus-visible:ring-ring/(--focus-share) rounded-md text-right outline-none focus-visible:ring-[3px] font-amount text-2xl font-semibold whitespace-nowrap tabular-nums">
        {format(cents)}
      </output>
      {children}
      <div className={cn("grid grid-cols-3", dense ? "gap-1" : "gap-1.5")}>
        {KEYS.map((key) => (
          <Button key={key} type="button" variant="ghost" size="touch" aria-label={key === "back" ? "Rub out" : undefined} onClick={() => onPress(key)} className="bg-pad-key text-pad-foreground hover:bg-pad-key/80 hover:text-pad-foreground font-amount text-lg tabular-nums">
            {key === "back" ? <Delete /> : key}
          </Button>
        ))}
      </div>
    </div>
  );
}
