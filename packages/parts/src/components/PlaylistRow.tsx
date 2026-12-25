import { useId, type ReactNode } from "react";
import { ListPlus, Plus } from "lucide-react";

/** A work as the row draws it. */
export interface PlaylistCardWork {
  id: string;
  title: string;
  coverUrl: string;
}

/** A playlist as the row shows it: `works` in the playlist's own order. */
export interface PlaylistCard {
  id: string;
  title: string;
  blurb: string;
  ranked: boolean;
  works: PlaylistCardWork[];
}

/**
 * An App's Playlists on its page (#811, spec #802): by title, each one button with
 * up to four of its works drawn as the medium's object (`object`, the App's own),
 * its title, its number of works, whether it is ranked and its blurb's first line;
 * after them **New playlist**, so the row is there with no playlists too. The row
 * scrolls sideways by itself when it doesn't fit. The page decides when it shows.
 */
export function PlaylistRow({ playlists, object, onOpen, onNew }: { playlists: PlaylistCard[]; object: (work: PlaylistCardWork) => ReactNode; onOpen: (id: string) => void; onNew: () => void }) {
  return (
    <section aria-label="Playlists" className="grid min-w-0 gap-2">
      <h2 className="text-muted-foreground text-sm font-medium">Playlists</h2>
      <div data-scroll-x className="overflow-x-auto">
        {/* p-1: room for a focus ring, which the scroller would clip. */}
        <ul className="flex w-max min-w-full items-stretch gap-3 p-1">
          {[...playlists]
            .sort((a, b) => a.title.localeCompare(b.title))
            .map((p) => (
              <li key={p.id} className="flex w-44 shrink-0">
                <Card playlist={p} object={object} onOpen={() => onOpen(p.id)} />
              </li>
            ))}
          <li className="flex w-44 shrink-0">
            <button
              type="button"
              onClick={onNew}
              className="text-muted-foreground hover:bg-accent focus-visible:ring-ring flex min-h-24 w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-2 text-sm font-medium focus-visible:ring-2 focus-visible:outline-none"
            >
              <Plus className="size-4" /> New playlist
            </button>
          </li>
        </ul>
      </div>
    </section>
  );
}

function Card({ playlist, object, onOpen }: { playlist: PlaylistCard; object: (work: PlaylistCardWork) => ReactNode; onOpen: () => void }) {
  const details = useId();
  const count = playlist.works.length;
  const blurb = playlist.blurb.split("\n")[0];
  return (
    <button
      type="button"
      data-playlist={playlist.title}
      aria-label={`Open the playlist ${playlist.title}`}
      aria-describedby={details}
      title={playlist.title}
      onClick={onOpen}
      className="hover:bg-accent focus-visible:ring-ring flex w-full min-w-0 flex-col items-stretch rounded-lg border p-2 text-left focus-visible:ring-2 focus-visible:outline-none"
    >
      {/* The covers overlap: four of them fit the card. */}
      <span aria-hidden="true" className="relative flex items-end">
        {count > 0 ? (
          playlist.works.slice(0, 4).map((w) => (
            <span key={w.id} className="w-20 shrink-0 not-first:-ml-14">
              {object(w)}
            </span>
          ))
        ) : (
          // With no works, the same height as a playlist with some, so the titles stand on one line.
          <>
            <span className="invisible w-20">{object({ id: "", title: "", coverUrl: "" })}</span>
            <ListPlus className="text-muted-foreground absolute bottom-4 left-8 size-4" />
          </>
        )}
      </span>
      <span className="mt-2 line-clamp-2 text-sm font-medium wrap-anywhere">{playlist.title}</span>
      <span id={details} className="text-muted-foreground block text-xs">
        <span className="block tabular-nums">
          {count} {count === 1 ? "work" : "works"}
          {playlist.ranked ? " · ranked" : ""}
        </span>
        {blurb && <span className="line-clamp-1 wrap-anywhere">{blurb}</span>}
      </span>
    </button>
  );
}
