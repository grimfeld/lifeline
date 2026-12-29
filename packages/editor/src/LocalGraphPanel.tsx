import { useMemo, useState } from "react";
import { buildLocalGraph, useDocumentTypes, type LinkIndex, type LinkRef } from "@lifeline/core";
import { Button, cn, GraphView, useNarrow } from "@lifeline/ui";

/**
 * The Local graph panel (CONTEXT.md): the open Document's neighbourhood —
 * links, backlinks and Ghost nodes — beside the linked mentions. Depth 1 by
 * default, toggleable to 2: each step a tap target of 24 px, a thumb's 44 px
 * where the container is narrow (a phone's Sheet; WCAG 2.5.8, ADR 0064).
 */
export function LocalGraphPanel({ docId, index, onOpen }: { docId: string; index: LinkIndex; onOpen: (ref: LinkRef, name: string) => void }) {
  const types = useDocumentTypes();
  const [depth, setDepth] = useState<1 | 2>(1);
  const narrow = useNarrow();
  const model = useMemo(() => buildLocalGraph(index, types, docId, depth), [index, types, docId, depth]);
  if (model.nodes.length <= 1) return null;
  return (
    <section>
      <div className="mb-1 flex items-center justify-between">
        <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Graph</h3>
        <div className="flex gap-1">
          {([1, 2] as const).map((d) => (
            <Button
              key={d}
              size={narrow ? "touch" : "icon-xs"}
              variant={depth === d ? "secondary" : "ghost"}
              // `touch` is 44 px high; a digit alone would leave it narrower than a thumb.
              className={cn("tabular-nums", narrow && "min-w-11", depth !== d && "text-muted-foreground")}
              onClick={() => setDepth(d)}
              aria-pressed={depth === d}
              aria-label={d === 1 ? "1 step" : "2 steps"}
            >
              {d}
            </Button>
          ))}
        </div>
      </div>
      <div className="h-44 overflow-hidden rounded-md border">
        <GraphView
          nodes={model.nodes}
          edges={model.edges}
          onSelect={(n) => {
            if (n.kind === "doc" && n.id.startsWith("d:")) {
              const id = n.id.slice(2);
              onOpen({ kind: "doc", id, type: index.byId.get(id)?.type ?? "" }, n.label);
            } else if (n.kind === "ghost") {
              onOpen({ kind: "unresolved", name: n.label }, n.label);
            }
          }}
        />
      </div>
    </section>
  );
}
