import { documentPanels, type Document, type LinkIndex } from "@lifeline/core";
import { BacklinksSection, LocalGraphPanel, UnlinkedNamesSection, useOpenLinkRef } from "@lifeline/editor";

/**
 * A Journal page's links (ADR 0068, amended): the unlinked names in its own
 * words, ready to link, then what links to it, then, beside a Day (`graph`,
 * set by its margin alone), its local graph (one or two steps, missing pages
 * as Ghost nodes). Days are never mention targets,
 * so their unlinked mentions are always empty and not shown. Given the Day
 * itself (`doc`), the other Apps' document panels come first, as in the editor's
 * links panel (the Memories panel lists the Memories dated that day).
 */
export function JournalLinks({
  docId,
  doc,
  index,
  graph,
  onFollow,
}: {
  docId: string;
  doc?: Document;
  index: LinkIndex;
  /** The local graph too: a Day's margin, never a period's page. */
  graph?: boolean;
  /** After a link is followed (a sheet closes). */
  onFollow?: () => void;
}) {
  const open = useOpenLinkRef(index);
  const onOpen: typeof open = (ref, name) => {
    onFollow?.();
    open(ref, name);
  };
  return (
    <div className="grid min-w-0 content-start gap-4 text-sm">
      {doc &&
        documentPanels().map((p) => {
          const Panel = p.component;
          return (
            <div key={`${p.appId}/${p.id}`} className="min-w-0 empty:hidden">
              <Panel doc={doc} index={index} />
            </div>
          );
        })}
      <UnlinkedNamesSection docId={docId} index={index} />
      <BacklinksSection docId={docId} index={index} onOpen={onOpen} />
      {graph && <LocalGraphPanel docId={docId} index={index} onOpen={onOpen} />}
    </div>
  );
}
