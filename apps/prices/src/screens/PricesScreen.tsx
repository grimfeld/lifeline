import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Amount, Badge, Button, Input, PageTitle, PhoneDock, PhoneFilters, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Tabs, TabsContent, TabsList, TabsTrigger, cn, Tip } from "@lifeline/ui";
import { formatHuman, todayStr } from "@lifeline/core";
import { Inbox, Pencil, Plus, ReceiptText, Ruler, Tag, TriangleAlert } from "lucide-react";
import { productHref, type Receipt, type Shop } from "../domain/types";
import { formatUnitPrice, measureOf, unitName } from "../domain/measure";
import { changesIn, cheapest, comparedBy, historiesByProduct, isUnmatched, linesByReceipt, needingAmount, observe, overallOf, sumOfLines, totalMismatch, type PricePoint } from "../domain/derive";
import { formatCents } from "../domain/money";
import { spanOf } from "../domain/stats";
import { useLines, useProducts, useReceipts, useShops } from "../data/repo";
import { ProductDialog } from "../components/ProductDialog";
import { ShopDialog } from "../components/ShopDialog";
import { ReceiptDialog } from "../components/ReceiptDialog";
import { AddPriceDialog } from "../components/AddPriceDialog";
import { NeedsAmountDialog } from "../components/NeedsAmountDialog";
import { PricesOverview } from "../components/PricesOverview";
import { shopColor } from "../components/PriceChart";

/** The register's filter on the noticed mark (ADR 0084). */
type Kind = "all" | "bought" | "noticed";
const KINDS: { value: Kind; label: string }[] = [
  { value: "all", label: "All receipts" },
  { value: "bought", label: "Bought" },
  { value: "noticed", label: "Noticed only" },
];

const SPANS = [
  { months: 3, label: "Last 3 months" },
  { months: 6, label: "Last 6 months" },
  { months: 12, label: "Last 12 months" },
];

function Pct({ v }: { v: number }) {
  const sign = v > 0 ? "+" : "";
  return <span className={cn("font-medium tabular-nums", v > 0.5 && "text-destructive dark:text-destructive/90", v < -0.5 && "text-success dark:text-success/90")}>{`${sign}${v.toFixed(1)}%`}</span>;
}

/**
 * Prices (ADR 0082): Products with their cheapest Shop, the Receipt
 * register with the unmatched inbox one tap away, the price change reading
 * per Shop, the Overview of spending over a span (ADR 0084), and the Shops
 * themselves.
 */
const NO_HISTORY: ReadonlyMap<string, PricePoint[]> = new Map();

export function PricesScreen() {
  const navigate = useNavigate();
  const products = useProducts();
  const shops = useShops();
  const receipts = useReceipts();
  const lines = useLines();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") ?? "products";

  const [search, setSearch] = useState("");
  const [onlyUnmatched, setOnlyUnmatched] = useState(false);
  const [kind, setKind] = useState<Kind>("all");
  const [months, setMonths] = useState(6);
  const [priceOpen, setPriceOpen] = useState(false);
  const [newReceipt, setNewReceipt] = useState(false);
  const [openReceipt, setOpenReceipt] = useState<Receipt | null>(null);
  const [newProduct, setNewProduct] = useState(false);
  const [editShop, setEditShop] = useState<Shop | null>(null);
  const [newShop, setNewShop] = useState(false);
  const [retyping, setRetyping] = useState(false);

  const today = todayStr();
  const obs = useMemo(() => observe(lines, receipts), [lines, receipts]);
  // Grouped once per data change, not rescanned per Product on every keystroke.
  // Each Product read by its compared-by unit (ADR 0084): cheapest and Price change follow it.
  const histories = useMemo(() => historiesByProduct(comparedBy(obs, products)), [obs, products]);
  const byReceipt = useMemo(() => linesByReceipt(lines), [lines]);
  const shopName = (id: string) => shops.find((s) => s.id === id)?.title ?? "?";
  const unmatchedByReceipt = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of lines) if (isUnmatched(l)) m.set(l.receiptId, (m.get(l.receiptId) ?? 0) + 1);
    return m;
  }, [lines]);
  const needsAmountTotal = useMemo(() => needingAmount(lines).length, [lines]);
  const unmatchedTotal = useMemo(() => [...unmatchedByReceipt.values()].reduce((a, b) => a + b, 0), [unmatchedByReceipt]);

  const productRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => !q || p.title.toLowerCase().includes(q))
      .map((p) => {
        const h = histories.get(p.id) ?? NO_HISTORY;
        const n = [...h.values()].reduce((s, pts) => s + pts.length, 0);
        return { p, best: cheapest(h), n, shops: h.size };
      });
  }, [products, histories, search]);

  const receiptRows = useMemo(
    () =>
      [...receipts]
        .filter((r) => !onlyUnmatched || (unmatchedByReceipt.get(r.id) ?? 0) > 0)
        .filter((r) => kind === "all" || r.noticed === (kind === "noticed"))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .map((r) => {
          const ls = byReceipt.get(r.id) ?? [];
          return { r, ls, sum: sumOfLines(ls), mismatch: totalMismatch(r, ls), unmatched: unmatchedByReceipt.get(r.id) ?? 0 };
        }),
    [receipts, byReceipt, onlyUnmatched, kind, unmatchedByReceipt],
  );

  const span = spanOf(months, today);
  const changeRows = useMemo(() => products.map((p) => ({ p, changes: changesIn(histories.get(p.id) ?? NO_HISTORY, span.from, span.to) })).filter((r) => r.changes.length > 0), [products, histories, span.from, span.to]);
  const overall = useMemo(() => overallOf(changeRows.map((r) => r.changes)), [changeRows]);

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Tag className="size-5" />
        <PageTitle size="sm" title="Prices" className="mr-auto" />
        <PhoneDock>
          <Button variant="outline" onClick={() => setPriceOpen(true)} disabled={products.length === 0 && shops.length === 0}>
            <Plus /> Price
          </Button>
          <Button onClick={() => setNewReceipt(true)}>
            <ReceiptText /> Receipt
          </Button>
        </PhoneDock>
      </div>

      {/* The needs-amount inbox is loud on every tab, never hidden behind one (ADR 0084). */}
      {needsAmountTotal > 0 && (
        <button type="button" className="border-warning bg-warning/10 hover:bg-warning/15 focus-visible:ring-ring flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none" onClick={() => setRetyping(true)}>
          <Ruler className="text-warning size-4 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="font-medium tabular-nums">
              {needsAmountTotal} line{needsAmountTotal === 1 ? "" : "s"} need{needsAmountTotal === 1 ? "s" : ""} an amount
            </span>{" "}
            — a product changed measure. Counted as spent, left out of unit prices until retyped.
          </span>
          <Badge variant="outline" className="border-warning text-warning shrink-0">
            Retype
          </Badge>
        </button>
      )}

      <Tabs value={tab} onValueChange={(v) => setSearchParams(v === "products" ? {} : { tab: v }, { replace: true })}>
        <PhoneDock order={1}>
          <TabsList>
            <TabsTrigger value="products">Products</TabsTrigger>
            <TabsTrigger value="receipts">
              Receipts
              {unmatchedTotal > 0 && (
                <Badge variant="destructive" className="ml-1.5 px-1.5">
                  {unmatchedTotal}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="change">Change</TabsTrigger>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="shops">Shops</TabsTrigger>
          </TabsList>
        </PhoneDock>

        <TabsContent value="products" className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2 empty:hidden">
            {/* Search and the product add lead the phone line; the receipt actions and tabs follow. */}
            <PhoneDock order={-1}>
              <Input aria-label="Search products" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products…" className="w-56 min-w-0 max-md:w-auto max-md:basis-40" />
              <Button variant="outline" className="md:ml-auto" onClick={() => setNewProduct(true)}>
                <Plus /> Product
              </Button>
            </PhoneDock>
          </div>
          {productRows.length === 0 ? (
            <div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
              {products.length === 0 ? "No products yet. Add a receipt or a price, or have an agent read a receipt photo for you." : "Nothing matches."}
            </div>
          ) : (
            <ul className="divide-y rounded-md border">
              {productRows.map(({ p, best, n, shops: nShops }) => (
                <li key={p.id}>
                  <button type="button" className="hover:bg-accent/50 flex w-full items-center gap-3 px-3 py-2 text-left text-sm" onClick={() => navigate(productHref(p.id))}>
                    <span className="min-w-0 flex-1 truncate">
                      {p.title} <span className="text-muted-foreground text-xs">· {unitName(measureOf(p))}</span>
                    </span>
                    <span className="text-muted-foreground hidden text-xs cq-sm:inline">
                      {n} price{n === 1 ? "" : "s"} · {nShops} shop{nShops === 1 ? "" : "s"}
                    </span>
                    {best ? (
                      <span className="flex items-center gap-1.5 tabular-nums">
                        <span className="size-2 rounded-full" style={{ background: shopColor(best.shopId, shops) }} />
                        <span className="text-muted-foreground max-w-24 truncate">{shopName(best.shopId)}</span>
                        <span className="font-amount font-medium whitespace-nowrap">{formatUnitPrice(best.point.unit, measureOf(p))}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="receipts" className="grid gap-3">
          {unmatchedTotal > 0 && (
            <button type="button" className="flex items-center gap-2 rounded-md border border-warning/50 bg-warning/10 px-3 py-1.5 text-left text-sm" onClick={() => setOnlyUnmatched(true)}>
              <Inbox className="size-4" /> {unmatchedTotal} unmatched line{unmatchedTotal === 1 ? "" : "s"} — the inbox. Open a receipt to match them to products.
            </button>
          )}
          <div className="flex flex-wrap items-center gap-2 empty:hidden">
            {/* The register's filters (ADR 0064): in place on the desk, a Filters sheet from the Phone dock on a phone. */}
            <PhoneDock>
              <PhoneFilters active={+onlyUnmatched + +(kind !== "all")}>
                <Button variant={onlyUnmatched ? "default" : "outline"} onClick={() => setOnlyUnmatched((v) => !v)} aria-pressed={onlyUnmatched}>
                  <Inbox /> Unmatched
                </Button>
                <Select value={kind} onValueChange={(v) => setKind(v as Kind)}>
                  <SelectTrigger className="w-40 max-md:w-full" aria-label="Bought or noticed">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KINDS.map((k) => (
                      <SelectItem key={k.value} value={k.value}>
                        {k.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </PhoneFilters>
            </PhoneDock>
          </div>
          {receiptRows.length === 0 ? (
            <div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">{receipts.length === 0 ? "No receipts yet." : "Nothing to show."}</div>
          ) : (
            <ul className="divide-y rounded-md border">
              {receiptRows.map(({ r, ls, sum, mismatch, unmatched }) => (
                <li key={r.id}>
                  <button type="button" className="hover:bg-accent/50 flex w-full items-center gap-3 px-3 py-2 text-left text-sm" onClick={() => setOpenReceipt(r)}>
                    <span className="text-muted-foreground w-24 shrink-0 tabular-nums">{formatHuman(r.date)}</span>
                    <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: shopColor(r.shopId, shops) }} />
                      {shopName(r.shopId)}
                      {r.branch && <span className="text-muted-foreground truncate text-xs">· {r.branch}</span>}
                    </span>
                    {unmatched > 0 && (
                      <Badge variant="outline" className="border-warning/60 text-warning">
                        {unmatched} unmatched
                      </Badge>
                    )}
                    {mismatch && <TriangleAlert className="size-3.5 text-warning" aria-label="Printed total differs from the lines" />}
                    {/* A Sighting is one shelf price: its marker stands where the line count would. */}
                    {r.noticed ? (
                      <Badge variant="outline" className="text-muted-foreground shrink-0" title="Noticed, not bought — a Sighting">
                        noticed
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground shrink-0 text-xs">
                        {ls.length} line{ls.length === 1 ? "" : "s"}
                      </span>
                    )}
                    <span className="font-amount min-w-20 shrink-0 text-right font-medium whitespace-nowrap tabular-nums">{formatCents(r.total > 0 ? r.total : sum)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="change" className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Select value={String(months)} onValueChange={(v) => setMonths(Number(v))}>
              <SelectTrigger aria-label="Time span" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SPANS.map((s) => (
                  <SelectItem key={s.months} value={String(s.months)}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-sm">
              Across the basket: {overall.median === null ? <span className="text-muted-foreground">not enough points yet</span> : <Pct v={overall.median} />}
              <span className="text-muted-foreground text-xs"> · median of {overall.n} product-shop pair{overall.n === 1 ? "" : "s"}</span>
            </span>
          </div>
          <p className="text-muted-foreground text-xs">Per shop, earliest to latest usual price in the span; promos left out. A product bought once at a shop says nothing.</p>
          {changeRows.length === 0 ? (
            <div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">Nothing bought twice at the same shop in this span.</div>
          ) : (
            <ul className="divide-y rounded-md border">
              {changeRows.map(({ p, changes }) => (
                <li key={p.id} className="grid gap-1 px-3 py-2 text-sm">
                  <button type="button" className="text-left font-medium hover:underline" onClick={() => navigate(productHref(p.id))}>
                    {p.title}
                  </button>
                  {changes.map((c) => (
                    <div key={c.shopId} className="text-muted-foreground flex items-center gap-2 text-xs">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: shopColor(c.shopId, shops) }} />
                      <span className="w-28 truncate">{shopName(c.shopId)}</span>
                      <span className="tabular-nums">
                        <Amount>{formatUnitPrice(c.first.unit, measureOf(p))}</Amount> → <Amount>{formatUnitPrice(c.last.unit, measureOf(p))}</Amount>
                      </span>
                      <Pct v={c.pct} />
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="overview">
          <PricesOverview products={products} shops={shops} receipts={receipts} lines={lines} />
        </TabsContent>

        <TabsContent value="shops" className="grid gap-3">
          <div className="flex items-center">
            <Button variant="outline" className="ml-auto" onClick={() => setNewShop(true)}>
              <Plus /> Shop
            </Button>
          </div>
          {shops.length === 0 ? (
            <div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">A shop is a chain — Lidl, Biocoop — never a branch.</div>
          ) : (
            <ul className="divide-y rounded-md border">
              {shops.map((s) => {
                const n = receipts.filter((r) => r.shopId === s.id).length;
                return (
                  <li key={s.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: shopColor(s.id, shops) }} />
                    <span className="min-w-0 flex-1 truncate">
                      {s.title}
                      {s.note && <span className="text-muted-foreground text-xs"> · {s.note}</span>}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {n} receipt{n === 1 ? "" : "s"}
                    </span>
                    <Tip label="Edit shop">
                      <Button variant="ghost" size="icon-sm" onClick={() => setEditShop(s)}>
                        <Pencil className="size-3.5" />
                      </Button>
                    </Tip>
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>
      </Tabs>

      <AddPriceDialog open={priceOpen} onOpenChange={setPriceOpen} />
      <ReceiptDialog open={newReceipt} onOpenChange={setNewReceipt} />
      <ReceiptDialog open={!!openReceipt} onOpenChange={(o) => !o && setOpenReceipt(null)} receipt={openReceipt} />
      <ProductDialog open={newProduct} onOpenChange={setNewProduct} />
      <NeedsAmountDialog open={retyping} onOpenChange={setRetyping} lines={lines} products={products} receipts={receipts} shops={shops} />
      <ShopDialog open={newShop} onOpenChange={setNewShop} />
      <ShopDialog open={!!editShop} onOpenChange={(o) => !o && setEditShop(null)} shop={editShop} />
    </div>
  );
}
