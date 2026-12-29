import { useDeferredValue, useMemo } from "react";
import { CommandGroup, CommandItem } from "@lifeline/ui";
import {
  displayTitle,
  docHref,
  documentType,
  formatHuman,
  PAGE_SEARCH_MIN,
  searchPages,
  useAllDocuments,
  useAllDocumentsFresh,
  usePrivateGate,
} from "@lifeline/core";
import { FileText } from "lucide-react";

/**
 * A page row's marker keyword: the palette's scorer gives it the lowest score
 * a shown row can have, so the Pages group always shows and always comes last,
 * below every Command a query matches.
 */
export const PAGE_MARK = "\u0000page";
/**
 * Whether the palette searches pages for `query`: from three letters, and not while a `!` makes
 * it an inline line (ADR 0088). `PalettePages` then says itself when nothing is found.
 */
export const searchesPages = (query: string) => !query.includes("!") && query.trim().length >= PAGE_SEARCH_MIN;
/** The palette lists this many pages at most: it finds one, it isn't the Vault's search. */
const PAGE_LIMIT = 20;

/**
 * The palette's page search (#899): below its Commands, the Days and other pages
 * whose words match the query, each with the words around the match. From three
 * letters; read off a deferred query, so typing never waits for it and the
 * Commands above are drawn first. Pages behind the Private lock are never listed
 * (the store drops them while locked, and `searchPages` again). Mount it only
 * while the palette is open: it reads every Document.
 */
export function PalettePages({ query, onOpen }: { query: string; onOpen: (href: string) => void }) {
  const deferred = useDeferredValue(query);
  // The store is read only from three letters on: below that, nothing subscribes to every Document.
  if (deferred.trim().length < PAGE_SEARCH_MIN) return null;
  return <PageHits query={deferred} onOpen={onOpen} />;
}

function PageHits({ query, onOpen }: { query: string; onOpen: (href: string) => void }) {
  const docs = useAllDocuments();
  const fresh = useAllDocumentsFresh();
  const gate = usePrivateGate();
  const hits = useMemo(
    () => (fresh ? searchPages(docs, query, { gate, typeOf: documentType, limit: PAGE_LIMIT }) : []),
    [fresh, docs, query, gate],
  );
  if (!fresh) return null;
  return (
    <CommandGroup heading="Pages">
      {hits.length === 0 ? (
        // A row, not loose text: the scorer keeps it last like the pages it stands for (cmdk moves only its rows' groups).
        <CommandItem value="page none" keywords={[PAGE_MARK]} disabled className="text-muted-foreground data-[disabled=true]:opacity-100">
          Nothing found in your pages.
        </CommandItem>
      ) : (
        hits.map(({ doc, snippet }) => {
          const def = documentType(doc.type);
          const Icon = def?.icon ?? FileText;
          const title = doc.type === "daily" ? formatHuman(doc.title) : displayTitle(doc, def);
          return (
            <CommandItem key={doc.id} value={`page ${doc.id}`} keywords={[PAGE_MARK]} className="items-start" onSelect={() => onOpen(docHref(doc, def))}>
              <Icon className="mt-0.5" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="line-clamp-2 [overflow-wrap:anywhere]">{title}</span>
                {snippet && <span className="text-muted-foreground line-clamp-2 text-xs [overflow-wrap:anywhere]">{snippet}</span>}
              </span>
            </CommandItem>
          );
        })
      )}
    </CommandGroup>
  );
}
