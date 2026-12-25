import { useMemo, useState } from "react";
import { DrawnPoster, OpenedPlaylist, PlaylistRow } from "@lifeline/parts";
import { Button, Card, CardContent, cn, toast } from "@lifeline/ui";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import type { Playlist, Work } from "../domain/types";
import { byTitle, moveInPlaylist, removeFromPlaylist, worksOf } from "../domain/playlist";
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
  const cards = [...playlists].sort(byTitle).map((p) => ({ id: p.id, title: p.title, blurb: p.body ?? "", ranked: p.ranked, works: worksOf(p, byId) }));
  return (
    <>
      <PlaylistRow playlists={cards} object={(w) => <DrawnPoster title={w.title} coverUrl={w.coverUrl} untitled />} onOpen={onOpen} onNew={() => setDialogOpen(true)} />
      <PlaylistDialog open={dialogOpen} onOpenChange={setDialogOpen} onCreated={onOpen} />
    </>
  );
}

/** One opened playlist, shown in place of the page (`OpenedPlaylist`), its works drawn as this App's. */
export function PlaylistPage({ playlist, items, onBack, onOpenWork }: { playlist: Playlist; items: Work[]; onBack: () => void; onOpenWork: (w: Work) => void }) {
  const [editing, setEditing] = useState(false);
  const works = worksOf(playlist, new Map(items.map((w) => [w.id, w])));
  return (
    <>
      <OpenedPlaylist
        title={playlist.title}
        blurb={playlist.body ?? ""}
        ranked={playlist.ranked}
        works={works}
        object={(w) => <DrawnPoster title={w.title} coverUrl={w.coverUrl} />}
        marks={(w) => <MarksGlance item={w} />}
        onBack={onBack}
        onOpenWork={onOpenWork}
        onMove={(w, delta) => void patchPlaylist(playlist, { workIds: moveInPlaylist(playlist.workIds, w.id, delta) })}
        onRemove={(w) => void patchPlaylist(playlist, { workIds: removeFromPlaylist(playlist.workIds, w.id) })}
        onEdit={() => setEditing(true)}
        onDelete={() => {
          void deletePlaylist(playlist.id);
          toast.success(`${playlist.title} deleted`);
          onBack();
        }}
      />
      <PlaylistDialog open={editing} onOpenChange={setEditing} playlist={playlist} />
    </>
  );
}

/** A playlist's works in order, with up/down/remove (its guarded list moves only through these) and a rank number when ranked. Its Peek's list; its page draws its own (`OpenedPlaylist`). */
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
