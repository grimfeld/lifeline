import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { displayTitle, docHref, documentType, useLinkIndex } from "@lifeline/core";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  TagChips,
  toast,
  Tip,
  ToggleGroup,
  ToggleGroupItem,
} from "@lifeline/ui";
import { ArrowLeft, Check, Pencil, Trash2 } from "lucide-react";
import type { Period } from "../domain/types";
import { colorVar } from "../domain/types";
import {
  average,
  booleanHeadline,
  checklist,
  collectedItems,
  collectionUniverse,
  currentStreak,
  formatValue,
  headline,
  longestStreak,
  markedDays,
} from "../domain/aggregate";
import { deleteEntry, deleteStat, useStat, useStatEntries } from "../data/repo";
import { AdditiveChart, CollectionChart, DotGrid, MeasurementChart } from "../components/charts";
import { AddEntryDialog } from "../components/AddEntryDialog";
import { EntryWhen } from "../components/EntryWhen";
import { StatEditorDialog } from "../components/StatEditorDialog";
import { QuotaToday } from "../components/QuotaToday";
import { useToday } from "../components/useToday";

const PERIODS: { value: Period; label: string; name: string }[] = [
  { value: "week", label: "7d", name: "Last 7 days" },
  { value: "month", label: "30d", name: "Last 30 days" },
  { value: "year", label: "Year", name: "This year" },
  { value: "all", label: "All", name: "All time" },
];

export function StatDetailScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const stat = useStat(id);
  const entries = useStatEntries(id);
  const linkIndex = useLinkIndex();
  // "Mentioned in": every Document whose body or Link field points at this Stat (Core link index, ADR 0018).
  const backlinks = useMemo(
    () =>
      (id ? linkIndex.backlinksTo(id) : []).flatMap((b) => {
        const src = linkIndex.byId.get(b.sourceId);
        if (!src) return [];
        return [{ sourceId: b.sourceId, title: displayTitle(src, documentType(src.type)), href: docHref(src), excerpt: b.context }];
      }),
    [linkIndex, id],
  );
  // Re-read on a new local day, once looked at again: today's amount starts from 0 (ADR 0139).
  const now = useToday();
  const [period, setPeriod] = useState<Period>("month");
  const [logOpen, setLogOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const sorted = useMemo(() => [...entries].sort((a, b) => b.ts.localeCompare(a.ts)), [entries]);
  const days = useMemo(() => markedDays(entries), [entries]);
  const items = useMemo(() => collectedItems(entries), [entries]);
  const missing = useMemo(() => (stat?.kind === "collection" ? checklist(stat.items, entries).filter((r) => r.collectedAt === null) : []), [stat, entries]);

  if (!stat) {
    return <div className="text-muted-foreground flex h-full items-center justify-center text-sm">Stat not found.</div>;
  }
  const color = colorVar(stat.color);

  let big = "";
  let caption = "";
  if (stat.kind === "additive") {
    big = formatValue(headline("additive", entries, period) ?? 0);
    caption = "total in period";
  } else if (stat.kind === "measurement") {
    const h = headline("measurement", entries, period);
    const avg = average(entries, period);
    big = h === null ? "—" : formatValue(h);
    caption = avg === null ? "latest reading" : `latest · avg ${formatValue(avg)}`;
  } else if (stat.kind === "boolean") {
    const h = booleanHeadline(days, period);
    big = h.denominator ? `${h.count} / ${h.denominator}` : String(h.count);
    caption = "days marked";
  } else {
    const universe = collectionUniverse(stat);
    big = universe ? `${items.length} / ${universe}` : String(items.length);
    caption = "items collected";
  }

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6 p-6">
      <div className="flex items-center gap-2">
        <Tip label="Back">
          <Button size="icon" variant="ghost" onClick={() => navigate("/app/stats")}>
            <ArrowLeft />
          </Button>
        </Tip>
        <span className="size-2.5 rounded-full" style={{ background: color }} />
        <h1 className="truncate text-2xl font-semibold tracking-tight">{stat.title}</h1>
        <div className="ml-auto flex items-center gap-1">
          <Tip label="Edit">
            <Button size="icon" variant="ghost" onClick={() => setEditOpen(true)}>
              <Pencil />
            </Button>
          </Tip>
          <Tip label="Delete stat">
            <Button size="icon" variant="ghost" onClick={() => setConfirmDelete(true)}>
              <Trash2 />
            </Button>
          </Tip>
          <Button onClick={() => setLogOpen(true)}>{stat.kind === "boolean" ? "Mark" : "Log"}</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex items-baseline gap-1">
          <span className="text-4xl font-semibold tabular-nums">{big}</span>
          {stat.unit && <span className="text-muted-foreground">{stat.unit}</span>}
          <span className="text-muted-foreground ml-1 text-sm">{caption}</span>
        </div>
        {(stat.tags ?? []).length > 0 && <TagChips tags={stat.tags} size="xs" />}
        {stat.kind === "boolean" && (
          <div className="text-muted-foreground text-sm">
            <span className="text-foreground font-medium">{currentStreak(days)}</span> day streak · best {longestStreak(days)}
          </div>
        )}
        {stat.kind !== "collection" && (
          <ToggleGroup value={period} onValueChange={(v) => setPeriod(v as Period)} aria-label="Period" className="ml-auto">
            {PERIODS.map((p) => (
              <ToggleGroupItem key={p.value} value={p.value} aria-label={p.name}>
                {p.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        {stat.quota > 0 && <QuotaToday stat={stat} entries={entries} now={now} className="basis-full" />}
      </div>

      <Card>
        <CardContent className="px-4">
          {stat.kind === "additive" && <AdditiveChart stat={stat} entries={entries} period={period} now={now} />}
          {stat.kind === "measurement" && <MeasurementChart stat={stat} entries={entries} period={period} />}
          {stat.kind === "boolean" && <DotGrid days={days} period={period} color={color} />}
          {stat.kind === "collection" && <CollectionChart stat={stat} items={items} />}
        </CardContent>
      </Card>

      {stat.kind === "collection" && items.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-muted-foreground text-sm font-medium">Collected</h2>
          <ul className="grid gap-1">
            {[...items].reverse().map((it) => (
              <li key={it.name} className="flex items-center gap-2 text-sm">
                <Badge variant="secondary">{it.name}</Badge>
                <span className="text-muted-foreground text-xs">{new Date(it.firstTs).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {missing.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-muted-foreground text-sm font-medium">Still to collect</h2>
          <ul className="flex flex-wrap gap-1">
            {missing.map((r) => (
              <li key={r.name} className="min-w-0">
                <Badge variant="outline" className="h-auto max-w-full whitespace-normal">
                  {r.name}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid gap-2">
        <h2 className="text-muted-foreground text-sm font-medium">Entries</h2>
        {sorted.length === 0 && <p className="text-muted-foreground text-sm">Nothing logged yet.</p>}
        <ul className="grid gap-1">
          {sorted.slice(0, 200).map((e) => {
            // What the Entry holds: the row reads it, and so does the dialog correcting its date.
            const logged = stat.kind === "boolean" ? "" : stat.kind === "collection" ? e.item : `${formatValue(e.value)}${stat.unit ? ` ${stat.unit}` : ""}`;
            return (
              <li key={e.id} className="bg-card flex items-center gap-3 rounded-md border px-3 py-1.5 text-sm">
                <span className="min-w-0 flex-1 truncate">{stat.kind === "boolean" ? <Check className="inline size-4" /> : logged}</span>
                <EntryWhen stat={stat} entry={e} name={logged ? `${stat.title} · ${logged}` : stat.title} />
                <Tip label="Delete entry">
                  <Button size="icon-sm" variant="ghost" onClick={() => void deleteEntry(e.id)}>
                    <Trash2 className="size-3.5" />
                  </Button>
                </Tip>
              </li>
            );
          })}
        </ul>
      </section>

      {backlinks.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-muted-foreground text-sm font-medium">Mentioned in</h2>
          <ul className="grid gap-1">
            {backlinks.map((b) => (
              <li key={b.sourceId}>
                <button
                  type="button"
                  className="text-sm hover:underline disabled:no-underline"
                  disabled={!b.href}
                  onClick={() => b.href && navigate(b.href)}
                >
                  {b.title}
                </button>
                {b.excerpt && <span className="text-muted-foreground ml-2 text-xs">{b.excerpt}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <AddEntryDialog open={logOpen} onOpenChange={setLogOpen} stat={stat} entries={entries} />
      <StatEditorDialog open={editOpen} onOpenChange={setEditOpen} stat={stat} />
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete "{stat.title}"?</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">Every logged entry for this stat is deleted with it. This cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                void deleteStat(stat.id).then(() => {
                  toast.success("Stat deleted");
                  navigate("/app/stats");
                });
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
