import { useState, type ReactNode } from "react";
import { cn } from "@lifeline/ui";
import { bookThickness, type BookType } from "../book";

/** How tall each medium stands in its tile, of the tallest (a comic): a book a little shorter, a manga smaller. A share of the stand, not a length. */
const HEIGHT: Record<BookType, string> = { comic: "h-full", book: "h-[94%]", manga: "h-[80%]" };

/**
 * A work of the Library's Gallery drawn as a book (#806): its real cover with a
 * fold down the spine (on the right for a manga, which opens from there) and page
 * edges as thick as its stored size says (`bookThickness`). With no cover, or one
 * that fails to load, the same book in a dashed outline with its title on it.
 *
 * Every book stands at the foot of a box of one shape, so the works of a row stand
 * on one line whatever their medium, and nothing jumps as covers arrive. Drawn for
 * the eye only (`aria-hidden`): the tile's Open button names the work. No motion.
 * `children` sit over the cover's top-left corner (the Library's slot number).
 */
export function DrawnBook({ title, coverUrl, type, size, children }: { title: string; coverUrl: string; type: BookType; size: number; children?: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  const shown = !!coverUrl && failed !== coverUrl;
  return (
    <span aria-hidden="true" data-drawn-book data-type={type} data-cover={shown ? "shown" : "outline"} className="flex aspect-4/5 w-full items-end justify-center">
      <span className={cn("relative flex max-w-full", HEIGHT[type])}>
        {shown ? (
          <span className="cover-edge relative aspect-2/3 h-full overflow-hidden rounded-l-xs rounded-r-sm shadow-sm">
            <img src={coverUrl} alt="" loading="lazy" onError={() => setFailed(coverUrl)} className="size-full object-cover" />
            <span className={cn("book-spine absolute inset-y-0 w-[7%]", type === "manga" ? "right-0 -scale-x-100" : "left-0")} />
          </span>
        ) : (
          <span className="border-muted-foreground text-muted-foreground flex aspect-2/3 h-full min-w-0 items-center justify-center overflow-hidden rounded-l-xs rounded-r-sm border border-dashed p-2 text-center text-xs">
            <span className="line-clamp-6 min-w-0 break-words">{title}</span>
          </span>
        )}
        {children}
        {/* The page edges: their width is the book's thickness, a measure from its size. */}
        <span
          data-page-edges
          style={{ width: bookThickness(size, type) }}
          className={cn("my-[3%] shrink-0 rounded-r-xs", shown ? "book-page-edges" : "border-muted-foreground border border-l-0 border-dashed")}
        />
      </span>
    </span>
  );
}
