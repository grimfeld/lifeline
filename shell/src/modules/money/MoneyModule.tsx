import { ChartLine, HandCoins, Landmark, LayoutGrid, PiggyBank, Search, Settings, Tag } from "lucide-react";
import { appsOfModule, screenRoute, screensOf } from "@lifeline/core";
import { overviewPage } from "../Overview";
import { handModule, pathsUnder, type ModulePlace } from "../handModule";
import { MoneyLookUp } from "./MoneyLookUp";
import { MoneySettings } from "./MoneySettings";

/**
 * Money's Overview: the month in one page. What Pocket says is left, what the
 * Budget says is spent, where the money sits, and what the bank will take
 * next — three Apps' Cards side by side, which no one App could show. The
 * default; each Workspace may rearrange it (ADR 0066), kept by Module, so one
 * arrangement shows at both its addresses.
 */
const MoneyOverview = overviewPage({
  moduleId: "money",
  title: "Money",
  subtitle: () => new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" }),
  defaults: [
    { cardId: "pocket.allowances", title: "What's left" },
    { cardId: "ledger.budget-month" },
    { cardId: "ledger.balances" },
    { cardId: "ledger.dues" },
  ],
});

/** Targets, the Budget's screen under Till's name: first at the desk, and a tab on a phone. */
const TARGETS: ModulePlace = { key: "targets", title: "Targets", icon: PiggyBank, screen: "ledger.budget" };

/**
 * Money's places at the desk (ADR 0057, 0150), what Till needs: Targets first
 * (the Budget's screen and Commands, under Till's name; "Budget" stays the
 * word for the whole month), then Overview at its own address (as the
 * Journal's; `/module/money` still shows it, and it is current there too),
 * then the places to read, and Money's Settings, which holds its raw data
 * links. Spend and Categorize join at the top in later parts of #946. Pocket,
 * Ledger and Prices keep their screens and their ownership; Money decides the
 * arrangement and the names ("Transactions", not "Ledger": the Module is the
 * ledger's context). A phone has a row of its own (`MONEY_PHONE_PLACES`).
 */
export const MONEY_PLACES: ModulePlace[] = [
  TARGETS,
  { key: "overview", title: "Overview", icon: LayoutGrid, page: "overview", standsFor: pathsUnder("/module/money$") },
  { key: "pocket", title: "Pocket", icon: HandCoins, screen: "pocket.home" },
  { key: "transactions", title: "Transactions", icon: Landmark, screen: "ledger.register" },
  { key: "reports", title: "Reports", icon: ChartLine, screen: "ledger.reports" },
  { key: "prices", title: "Prices", icon: Tag, screen: "prices.home" },
  { key: "settings", title: "Settings", icon: Settings, page: "settings" },
];

/**
 * Where Look up stands: every place reached from it. Overview (both its
 * addresses), Look up itself, Settings and the raw data opened from it, the
 * Register and its tabs (its own path alone: the Budget, Targets, sits under
 * it), Pocket, Reports, and Prices with its Product pages. App routes come
 * from the registry, so they are read when asked, not when this loads.
 */
export function lookUpStandsFor(pathname: string): boolean {
  const route = (id: string) => {
    const s = screensOf().find((x) => x.id === id);
    return s ? [screenRoute(s)] : [];
  };
  const bases = appsOfModule("money").flatMap((a) => (a.types ?? []).map((t) => `/base/${t.id}`));
  return pathsUnder(
    "/module/money$",
    "/module/money/overview",
    "/module/money/look-up",
    "/module/money/settings",
    ...route("ledger.register").map((r) => `${r}$`),
    ...route("ledger.reports"),
    ...route("pocket.home"),
    ...route("prices.home"),
    ...bases,
  )(pathname);
}

/**
 * Money's places on a phone (ADR 0150): one row of equal tabs that doesn't
 * scroll, above Core's Phone bar, ending with Look up, which leads to every
 * other place. Targets alone before it for now; Spend and Categorize join it
 * in later parts of #946, for four.
 */
export const MONEY_PHONE_PLACES: ModulePlace[] = [
  TARGETS,
  { key: "look-up", title: "Look up", icon: Search, page: "look-up", standsFor: lookUpStandsFor },
];

export const moneyShell = handModule({
  id: "money",
  title: "Money",
  places: MONEY_PLACES,
  phonePlaces: MONEY_PHONE_PLACES,
  rawData: false,
  pages: [
    { path: "", component: MoneyOverview },
    { path: "overview", component: MoneyOverview },
    { path: "look-up", component: MoneyLookUp },
    { path: "settings", component: MoneySettings },
  ],
});
