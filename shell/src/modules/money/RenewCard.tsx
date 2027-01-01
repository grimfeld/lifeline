import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, Card, CardAction, CardContent, CardHeader, CardTitle, useNarrow } from "@lifeline/ui";
import { formatCents } from "@lifeline/app-ledger";
import { faceOf, periodLabel, useRenewals, type Allowance } from "@lifeline/app-pocket";

/**
 * The renewing behind Spend's Card, held by the page: the Card moves when the
 * first Allowance starts running, and may go away, so where focus goes next is
 * remembered above it. That is the first new Allowance running, on its row;
 * else (what was made has ended too) its own Renew in the Card.
 */
export function useRenewCard() {
  const { ended, renew, renewAll } = useRenewals();
  const [made, setMade] = useState<string[]>([]);
  // The pressed button's page: what is made shows up in it.
  const page = useRef<Element | null>(null);

  // What was made shows once the Documents are read again: look after each render until it does, once.
  const handled = useRef<string[]>(made);
  useEffect(() => {
    if (handled.current === made) return;
    const find = (selector: (id: string) => string) => made.map((id) => page.current?.querySelector<HTMLElement>(selector(id))).find(Boolean);
    const next = find((id) => `[data-spend-allowance][data-allowance-id="${id}"] > button`) ?? find((id) => `[data-renew="${id}"]`);
    if (!next) return;
    handled.current = made;
    next.focus();
  });

  const rememberPage = (button: Element) => {
    page.current = button.closest("[data-spend-page]");
  };
  return {
    ended,
    renew: async (a: Allowance, button: Element) => {
      rememberPage(button);
      const id = await renew(a);
      if (id) setMade([id]);
    },
    renewAll: async (button: Element) => {
      rememberPage(button);
      setMade(await renewAll());
    },
  };
}

/** The ended Allowances that can be renewed (spec #949), each with Renew, and Renew all when there are several; with none, nothing. */
export function RenewCard({ renewal, as = "h2" }: { renewal: ReturnType<typeof useRenewCard>; as?: "h2" | "h3" }) {
  const size = useNarrow() ? "touch" : "sm";
  const { ended } = renewal;
  if (ended.length === 0) return null;
  return (
    <Card data-spend-renew size="sm" className="min-w-0">
      <CardHeader>
        <CardTitle as={as} className="min-w-0 self-center">
          Ended allowances
        </CardTitle>
        {ended.length > 1 && (
          <CardAction className="self-center">
            <Button variant="outline" size={size} onClick={(e) => void renewal.renewAll(e.currentTarget)}>
              <RefreshCw /> Renew all
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <ul className="grid min-w-0 gap-2">
          {ended.map((a) => (
            <li key={a.id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <span aria-hidden className="w-8 shrink-0 text-center text-base">
                {faceOf(a)}
              </span>
              {/* The name keeps at least 7rem; short of that, the amount and Renew wrap under it, whole. */}
              <span className="grid min-w-0 grow basis-28">
                <span data-renew-name className="min-w-0 font-medium break-words">
                  {a.name}
                </span>
                <span className="text-muted-foreground text-sm">{periodLabel(a)}</span>
              </span>
              <span className="ml-auto flex shrink-0 items-center gap-3">
                <span data-renew-amount className="font-amount font-semibold whitespace-nowrap tabular-nums">{formatCents(a.amount)}</span>
                <Button data-renew={a.id} variant="outline" size={size} aria-label={`Renew ${a.name}`} onClick={(e) => void renewal.renew(a, e.currentTarget)}>
                  Renew
                </Button>
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
