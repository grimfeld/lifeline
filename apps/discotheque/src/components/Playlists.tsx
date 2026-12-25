import { useMemo, useState } from "react";
import { DrawnSleeve, PlaylistRow } from "@lifeline/parts";
import { Button, Card, CardContent, cn, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, toast } from "@lifeline/ui";
import { ArrowDown, ArrowLeft, ArrowUp, MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import type { Playlist, Work } from "../domain/types";
import { moveInPlaylist, removeFromPlaylist, worksOf } from "../domain/playlist";
import { deletePlaylist, patchPlaylist, usePlaylists } from "../data/repo";
import { Cover } from "./Cover";
import { MarksGlance } from "./Marks";
import { PlaylistDialog } from "./PlaylistDialog";

/**
 * The App's Playlists on its page (CONTEXT.md, ADR 0141, #811): the shared row
 * (`PlaylistRow`), and the dialog its New playlist opens. A new one is handed to
 * `onOpen`, as a pressed one is.
 */
export function Playlists({ items, onOpen }: { items: Work[]; onOpen: (id: string) => void }) {
  const playlists = usePlaylists();
  const byId = useMemo(() => new Map(items.map((w) => [w.id, w])), [items]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const cards = playlists.map((p) => ({ id: p.id, title: p.title, blurb: p.body ?? "", ranked: p.ranked, works: worksOf(p, byId) }));
  return (
    <>
      <PlaylistRow playlists={cards} object={(w) => <DrawnSleeve title={w.title} coverUrl={w.coverUrl} />} onOpen={onOpen} onNew={() => setDialogOpen(true)} />
      <PlaylistDialog open={dialogOpen} onOpenChange={setDialogOpen} onCreated={onOpen} />
    </>
  );
}

/** One opened playlist, shown in place of the page: blurb, then its works in order, with up/down/remove and a rank number when ranked. */
export function PlaylistPage({ playlist, items, onBack, onOpenWork }: { playlist: Playlist; items: Work[]; onBack: () => void; onOpenWork: (w: Work) => void }) {
  const [editing, setEditing] = useState(false);
  const works = worksOf(playlist, new Map(items.map((w) => [w.id, w])));
  return (
    <div className="grid gap-3">
      <div className="flex items-start gap-2">
        <Button size="icon-sm" variant="ghost" aria-label="All playlists" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg leading-tight font-semibold">{playlist.title}</h2>
          <div className="text-muted-foreground text-xs">
            {works.length} {works.length === 1 ? "work" : "works"}
            {playlist.ranked ? " · ranked" : ""}
          </div>
          {playlist.body && <p className="text-muted-foreground mt-1 text-sm whitespace-pre-wrap">{playlist.body}</p>}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label="Playlist actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setEditing(true)}>
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                void deletePlaylist(playlist.id);
                toast.success(`${playlist.title} deleted`);
                onBack();
              }}
            >
              <Trash2 /> Delete playlist
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <PlaylistWorks playlist={playlist} works={works} onOpenWork={onOpenWork} />
      <PlaylistDialog open={editing} onOpenChange={setEditing} playlist={playlist} />
    </div>
  );
}

/** A playlist's works in order, with up/down/remove (its guarded list moves only through these) and a rank number when ranked. Shared by its page and its Peek. */
export function PlaylistWorks({ playlist, works, onOpenWork }: { playlist: Playlist; works: Work[]; onOpenWork: (w: Work) => void }) {
  const move = (w: Work, delta: -1 | 1) => void patchPlaylist(playlist, { workIds: moveInPlaylist(playlist.workIds, w.id, delta) });
  return (
    <>
      {works.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground p-8 text-center text-sm">Nothing here yet — open a work and choose “Add to playlist…”.</CardContent>
        </Card>
      ) : (
        <ol className="grid gap-1.5">
          {works.map((w, i) => (
            <li key={w.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
              {playlist.ranked && <span className="text-muted-foreground w-6 shrink-0 text-right text-sm tabular-nums">{i + 1}</span>}
              <button type="button" aria-label={`Open ${w.title}`} className="shrink-0" onClick={() => onOpenWork(w)}>
                <Cover item={w} className="h-14 w-10 rounded border shadow-sm" />
              </button>
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpenWork(w)}>
                <div className="truncate text-sm font-medium">{w.title}</div>
                <div className="text-muted-foreground flex items-center gap-2 truncate text-xs">
                  <span className="truncate">
                    {w.creator}
                    {w.creator && w.year ? " · " : ""}
                    {w.year || ""}
                  </span>
                  <MarksGlance item={w} />
                </div>
              </button>
              <div className="flex shrink-0 items-center">
                <Button size="icon-sm" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(w, -1)}>
                  <ArrowUp className={cn(i === 0 && "opacity-30")} />
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Move down" disabled={i === works.length - 1} onClick={() => move(w, 1)}>
                  <ArrowDown className={cn(i === works.length - 1 && "opacity-30")} />
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Remove from playlist" onClick={() => void patchPlaylist(playlist, { workIds: removeFromPlaylist(playlist.workIds, w.id) })}>
                  <X />
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
