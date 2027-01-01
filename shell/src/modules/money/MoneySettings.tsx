import { useId } from "react";
import { Link } from "react-router";
import { Page, PageHeader } from "@lifeline/ui";
import { useRawData } from "../RawDataLinks";

/**
 * Money's Settings (spec #947): a page of Money's own, which holds its raw
 * data links, the Bases of the types its Apps own (Transactions, Accounts,
 * Allowances, Products…), so its list of places keeps to what Till needs. Each
 * link opens its Base as the list of places did; a row is a thumb's 44 px in a
 * narrow container.
 */
export function MoneySettings() {
  const links = useRawData("money");
  const rawDataId = useId();
  return (
    <Page>
      <PageHeader title="Settings" />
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
                className="hover:bg-accent focus-visible:ring-ring/50 flex min-h-9 items-center gap-2 rounded-md px-2 text-sm outline-none focus-visible:ring-[3px] cq-max-md:min-h-11"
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
