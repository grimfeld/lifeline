import { ChartLine, HandCoins, Landmark, LayoutGrid, PiggyBank, Settings, Tag } from "lucide-react";
import { overviewPage } from "../Overview";
import { handModule, pathsUnder, type ModulePlace } from "../handModule";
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

/**
 * Money's places at the desk (ADR 0057, 0150), what Till needs: Targets first
 * (the Budget's screen and Commands, under Till's name; "Budget" stays the
 * word for the whole month), then Overview at its own address (as the
 * Journal's; `/module/money` still shows it, and it is current there too),
 * then the places to read, and Money's Settings, which holds its raw data
 * links. Spend and Categorize join at the top in later parts of #946. Pocket,
 * Ledger and Prices keep their screens and their ownership; Money decides the
 * arrangement and the names ("Transactions", not "Ledger": the Module is the
 * ledger's context). A phone shows the same places until its row of its own.
 */
export const MONEY_PLACES: ModulePlace[] = [
  { key: "targets", title: "Targets", icon: PiggyBank, screen: "ledger.budget" },
  { key: "overview", title: "Overview", icon: LayoutGrid, page: "overview", standsFor: pathsUnder("/module/money$") },
  { key: "pocket", title: "Pocket", icon: HandCoins, screen: "pocket.home" },
  { key: "transactions", title: "Transactions", icon: Landmark, screen: "ledger.register" },
  { key: "reports", title: "Reports", icon: ChartLine, screen: "ledger.reports" },
  { key: "prices", title: "Prices", icon: Tag, screen: "prices.home" },
  { key: "settings", title: "Settings", icon: Settings, page: "settings" },
];

export const moneyShell = handModule({
  id: "money",
  title: "Money",
  places: MONEY_PLACES,
  rawData: false,
  pages: [
    { path: "", component: MoneyOverview },
    { path: "overview", component: MoneyOverview },
    { path: "settings", component: MoneySettings },
  ],
});
