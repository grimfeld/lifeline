import { useId } from "react";
import { Link } from "react-router";
import { Page, PageHeader, RadioCards, toast } from "@lifeline/ui";
import { LIFELINE_THEME, saveModuleTheme, useCurrentWorkspace } from "@lifeline/core";
import { useRawData } from "../RawDataLinks";
import { MONEY_LOOKS } from "./moneyLooks";

/**
 * Money's Settings (spec #947): a page of Money's own. It offers the look Money
 * wears (spec #953, ADR 0143), Lifeline's theme until another is chosen, the
 * Workspace's choice, synced; what shows checked is what is saved, so a save
 * that fails leaves the earlier choice checked, and a toast says so. It holds its raw
 * data links, the Bases of the types its Apps own (Transactions, Accounts,
 * Allowances, Products…), so its list of places keeps to what Till needs. Each
 * link opens its Base as the list of places did; a row is a thumb's 44 px in a
 * narrow container.
 */
export function MoneySettings() {
  const links = useRawData("money");
  const rawDataId = useId();
  const themeId = useId();
  const ws = useCurrentWorkspace();
  const saved = ws?.appearance?.modules?.money;
  const look = (MONEY_LOOKS.find((l) => l.theme.id === saved)?.theme ?? LIFELINE_THEME).id;

  async function choose(id: string) {
    try {
      await saveModuleTheme("money", id === LIFELINE_THEME.id ? undefined : id);
    } catch (err) {
      console.error("[money] the theme was not saved", err);
      toast.error("The theme couldn't be saved. Try again.");
    }
  }

  return (
    <Page>
      <PageHeader title="Settings" />
      <section className="flex min-w-0 flex-col gap-2">
        <h2 id={themeId} className="text-muted-foreground text-sm font-medium">
          Theme
        </h2>
        <RadioCards
          aria-labelledby={themeId}
          name="money-theme"
          value={look}
          options={MONEY_LOOKS.map((l) => ({ value: l.theme.id, label: l.label, blurb: l.blurb }))}
          onValueChange={(id) => void choose(id)}
        />
      </section>
      <section className="flex min-w-0 flex-col gap-2" aria-labelledby={rawDataId}>
        <h2 id={rawDataId} className="text-muted-foreground text-sm font-medium">
          Raw data
        </h2>
        <p className="text-sm">Every type Money keeps, as a table in the Bases: each record, all of its fields.</p>
        <ul className="flex min-w-0 flex-col gap-0.5">
          {links.map(({ id, href, label, icon: Icon }) => (
            <li key={id} className="min-w-0">
              <Link
                to={href}
                className="hover:bg-accent focus-visible:ring-ring/(--focus-share) flex min-h-9 items-center gap-2 rounded-md px-2 text-sm outline-none focus-visible:ring-[3px] cq-max-md:min-h-11"
              >
                <Icon className="size-4 shrink-0" />
                <span className="min-w-0 truncate">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
