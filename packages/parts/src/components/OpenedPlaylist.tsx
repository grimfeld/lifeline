import type { ReactNode } from "react";
import { Button, Card, CardContent, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, PageHeader, cn, useNarrow } from "@lifeline/ui";
import { ArrowDown, ArrowLeft, ArrowUp, MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import { playlistSummary } from "../playlist";
import type { PlaylistCardWork } from "./PlaylistRow";
import { TileAction, TileMoreButton } from "./WorkTileFrame";

/** A work as an opened playlist lists it. */
export interface OpenedPlaylistWork extends PlaylistCardWork {
  creator: string;
  /** 0 = none. */
  year: number;
}

/**
 * An App's Playlist, opened in place of its page (#812, spec #802): **Back**, its
 * title as the page heading with its ⋯ menu (Edit, Delete) and its blurb, then its
 * works in order, each drawn as the medium's object (`object`, the App's own) with
 * its title, creator, year and marks, numbered when ranked. A playlist is a guarded
 * list: its works move only through **Move up**, **Move down** and **Remove**, 44 px
 * each way, which drop to a row of their own in a narrow container. The App writes what
 * they ask for. The playlist's Peek draws its own, plainer list.
 */
export function OpenedPlaylist<W extends OpenedPlaylistWork>({
  title,
  blurb,
  ranked,
  works,
  object,
  marks,
  onBack,
  onOpenWork,
  onMove,
  onRemove,
  onEdit,
  onDelete,
}: {
  title: string;
  blurb: string;
  ranked: boolean;
  works: W[];
  object: (work: W) => ReactNode;
  marks: (work: W) => ReactNode;
  onBack: () => void;
  onOpenWork: (work: W) => void;
  onMove: (work: W, delta: -1 | 1) => void;
  onRemove: (work: W) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const narrow = useNarrow();
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <div>
        <Button variant="ghost" size={narrow ? "touch" : "sm"} onClick={onBack}>
          <ArrowLeft /> Back
        </Button>
      </div>
      <div className="grid min-w-0 gap-1">
        <PageHeader className="items-start" documentTitle={title} title={<span title={title} className="line-clamp-2 wrap-anywhere">{title}</span>}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <TileMoreButton aria-label="Playlist actions">
                <MoreHorizontal className="size-4" />
              </TileMoreButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onEdit}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <Trash2 /> Delete playlist
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </PageHeader>
        <p className="text-muted-foreground text-xs tabular-nums">{playlistSummary(works.length, ranked)}</p>
        {blurb && <p className="text-muted-foreground text-sm whitespace-pre-wrap wrap-anywhere">{blurb}</p>}
      </div>

      {works.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground p-8 text-center text-sm">Nothing here yet — open a work and choose “Add to playlist…”.</CardContent>
        </Card>
      ) : (
        <ol className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {works.map((w, i) => {
            const meta = [w.creator, w.year || ""].filter(Boolean).join(" · ");
            const actions = (
              <div className={cn("flex shrink-0 items-center", narrow && "w-full justify-end")}>
                <TileAction label="Move up" disabled={i === 0} onPress={() => onMove(w, -1)}>
                  <ArrowUp className="size-4" />
                </TileAction>
                <TileAction label="Move down" disabled={i === works.length - 1} onPress={() => onMove(w, 1)}>
                  <ArrowDown className="size-4" />
                </TileAction>
                <TileAction label="Remove" onPress={() => onRemove(w)}>
                  <X className="size-4" />
                </TileAction>
              </div>
            );
            return (
              <li key={w.id} data-playlist-work={w.title} className={cn("flex min-w-0 items-center gap-3 rounded-lg border p-2", narrow && "flex-wrap")}>
                {ranked && (
                  <span data-rank className="text-muted-foreground w-6 shrink-0 text-right text-sm tabular-nums">
                    {i + 1}
                  </span>
                )}
                <button type="button" aria-label={`Open ${w.title}`} onClick={() => onOpenWork(w)} className="focus-visible:ring-ring w-24 shrink-0 rounded-sm focus-visible:ring-2 focus-visible:outline-none">
                  {object(w)}
                </button>
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <button type="button" data-open-title title={w.title} onClick={() => onOpenWork(w)} className="focus-visible:ring-ring min-h-11 min-w-0 rounded-sm text-left focus-visible:ring-2 focus-visible:outline-none">
                    <span className="line-clamp-2 text-sm font-medium wrap-anywhere">{w.title}</span>
                    {meta && <span className="text-muted-foreground line-clamp-1 text-xs wrap-anywhere">{meta}</span>}
                  </button>
                  <div className="text-muted-foreground text-xs">{marks(w)}</div>
                </div>
                {actions}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
