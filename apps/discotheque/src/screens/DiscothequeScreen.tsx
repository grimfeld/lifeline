import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Button, Card, CardContent, cn, Input, PhoneDock, PhoneFilters, usePhone, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@lifeline/ui";
import { ShelfControl } from "@lifeline/parts";
import { todayStr } from "@lifeline/core";
import { Heart, Plus, SlidersHorizontal, Sparkles } from "lucide-react";
import { useWorks } from "../data/repo";
import { GALLERY_SORTS, isLiked, matchesSearch, onShelf, SHELVES, shelfLabel, sortGallery, type GallerySort, type Shelf } from "../domain/browse";
import { PlaylistPage, Playlists } from "../components/Playlists";
import { usePlaylists } from "../data/repo";
import { AddWorkDialog } from "../components/AddWorkDialog";
import { WorkTile } from "../components/WorkTile";
import { InProgress } from "../components/InProgress";
import { QuickAdd } from "../components/QuickAdd";
import { EnrichDialog } from "../components/EnrichDialog";
import { workHref } from "../constants";
import { discothequeParts } from "../parts";

/** The ♥ chip (ADR 0035): only what I liked. */
function LikedChip({ value, onChange, count }: { value: boolean; onChange: (v: boolean) => void; count: number }) {
  return (
    <button
      type="button"
      aria-pressed={value}
      title="Only what I liked"
      className={cn("inline-flex w-fit items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition-colors", value ? "border-rose-500 bg-rose-500 text-white" : "hover:bg-accent")}
      onClick={() => onChange(!value)}
    >
      <Heart className={cn("size-3", value && "fill-current")} /> Liked
      {count ? <span className="opacity-70">{count}</span> : null}
    </button>
  );
}

function emptyMessage(shelf: Shelf): string {
  switch (shelf) {
    case "UNSTARTED":
      return "Nothing to listen to yet — add something above.";
    case "IN_PROGRESS":
      return "Nothing playing — start something from the shelf.";
    case "DONE":
      return "Nothing listened yet.";
    case "ABANDONED":
      return "Nothing dropped.";
    default:
      return "The Discotheque is empty — add your first album above.";
  }
}

/** The Discotheque (ADR 0024): the Gallery of albums you land on. */
export function DiscothequeScreen() {
  const items = useWorks();
  const [addOpen, setAddOpen] = useState(false);
  const phone = usePhone();
  const [lookupOpen, setLookupOpen] = useState(false);
  const navigate = useNavigate();
  const [shelf, setShelf] = useState<Shelf>("ALL");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<GallerySort>("ADDED");
  const [likedOnly, setLikedOnly] = useState(false);
  // The opened playlist, shown in place of the page; it has no address. By id, so it shows the live record.
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = usePlaylists().find((p) => p.id === openId);

  const shelfCounts = useMemo(() => new Map<Shelf, number>(SHELVES.map((s) => [s, items.filter((m) => onShelf(m, s)).length])), [items]);
  const likedCount = useMemo(() => items.filter(isLiked).length, [items]);
  const gallery = useMemo(
    () => sortGallery(items.filter((m) => onShelf(m, shelf) && (!likedOnly || isLiked(m)) && matchesSearch(m, q)), sort),
    [items, shelf, likedOnly, q, sort],
  );
  // One shared read of Parts for every tile's status line, never one per tile.
  const runs = discothequeParts.useTileRuns(gallery);
  // What is in progress: only while nothing is filtered (the Gallery is then every album).
  const inProgress = useMemo(() => (shelf === "ALL" && !likedOnly && !q.trim() ? gallery.filter((m) => m.engagement === "IN_PROGRESS") : []), [gallery, shelf, likedOnly, q]);
  const today = todayStr();

  if (opened) {
    return (
      <div className="mx-auto grid w-full max-w-4xl gap-5 p-6">
        <PlaylistPage playlist={opened} items={items} onBack={() => setOpenId(null)} onOpenWork={(w) => navigate(workHref(w.id))} />
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-5 p-6">
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Discotheque</h1>
          <PhoneDock>
            <div className="flex items-center gap-2 max-md:contents">
              {/* Phone: an icon, so search, Filters and the adds share one line. */}
              <Button variant="outline" size={phone ? "icon-sm" : "sm"} aria-label={phone ? "Add with details" : undefined} title={phone ? "Add with details" : undefined} onClick={() => setAddOpen(true)}>
                {phone ? <Plus /> : <><SlidersHorizontal /> Add with details…</>}
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Enrich from MusicBrainz" title="Enrich from MusicBrainz" onClick={() => setLookupOpen(true)}>
                <Sparkles />
              </Button>
            </div>
          </PhoneDock>
        </div>
        <QuickAdd />
      </div>

      <InProgress works={inProgress} onOpen={(id) => navigate(workHref(id))} />

      {/* The Playlists: while no shelf and no search narrows the page. */}
      {shelf === "ALL" && !q.trim() && <Playlists items={items} onOpen={setOpenId} />}

      <div className="grid gap-3">
        {/* The Shelf: above the search on the desk, a select in the Phone dock on a phone. */}
        <PhoneDock order={1}>
          <ShelfControl shelves={SHELVES} value={shelf} onChange={setShelf} labelOf={(s) => shelfLabel(s, "music")} counts={shelfCounts} />
        </PhoneDock>
        <PhoneDock>
          {/* Desk: the chips stay above the search; phone: they and the sort go in the Filters sheet. */}
          {/* ui-allow: viewport-breakpoint — the Phone dock's wrapper */}
          <div className="flex flex-1 flex-wrap gap-2 max-md:contents">
            {/* ui-allow: viewport-breakpoint — the search's share of the Phone dock */}
            <Input aria-label="Search albums" className="flex-1 md:min-w-40 max-md:w-auto max-md:basis-36" placeholder="Search album, artist, reason, #tag…" value={q} onChange={(e) => setQ(e.target.value)} />
            <PhoneFilters active={+likedOnly + +(sort !== "ADDED")}>
              {/* ui-allow: viewport-breakpoint — the desk's chips, in the Filters sheet on a phone */}
              <div className="w-full md:-order-1">
                <LikedChip value={likedOnly} onChange={setLikedOnly} count={likedCount} />
              </div>
              <Select value={sort} onValueChange={(v) => setSort(v as GallerySort)}>
                <SelectTrigger className="w-44" aria-label="Sort">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GALLERY_SORTS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </PhoneFilters>
          </div>
        </PhoneDock>

        {gallery.length === 0 ? (
          <Card>
            <CardContent className="text-muted-foreground p-8 text-center text-sm">{q.trim() ? "Nothing matches that search." : likedOnly ? "Nothing liked here yet." : emptyMessage(shelf)}</CardContent>
          </Card>
        ) : (
          // 11rem: three 44 px actions side by side and room for the sleeve; a narrow container keeps two columns, its ⋯ beside the title.
          <div className="cq-max-md:grid-cols-2 grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-3 gap-y-5">
            {gallery.map((m) => (
              <WorkTile key={m.id} item={m} run={runs.get(m.id)} today={today} onOpen={(it) => navigate(workHref(it.id))} />
            ))}
          </div>
        )}
      </div>

      <AddWorkDialog open={addOpen} onOpenChange={setAddOpen} />
      <EnrichDialog open={lookupOpen} onOpenChange={setLookupOpen} />
    </div>
  );
}
