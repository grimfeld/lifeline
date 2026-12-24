import { useNavigate } from "react-router";
import { displayTitle, docHref, formatHuman, useLinkIndex, useLinkIndexFresh, type CardProps, type CardSettings } from "@lifeline/core";
import { CardUnavailable } from "@lifeline/ui";
import { mentionsOf } from "../domain/mentions";
import { DAILY } from "../domain/types";
import { EmptyCard } from "../components/EmptyCard";

/** Card: linked mentions of one note, newest first (knobs: target note, count). */
export function MentionsCard({ settings, configure }: CardProps) {
  const target = String(settings.target ?? "");
  const count = Number(settings.count ?? 10);
  const index = useLinkIndex();
  const navigate = useNavigate();
  const note = index.byId.get(target);
  const fresh = useLinkIndexFresh();
  if (!note) return fresh && <CardUnavailable message="That Document no longer exists." onConfigure={configure} />;
  const list = mentionsOf(index, note.id).slice(0, count);
  if (list.length === 0) return <EmptyCard>Nothing links to {displayTitle(note)} yet.</EmptyCard>;
  return (
    <ul className="grid content-start gap-1 overflow-y-auto">
      {list.map((m, i) => {
        const src = index.byId.get(m.noteId);
        if (!src) return null;
        return (
          <li key={`${m.noteId}-${i}`}>
            <button className="hover:bg-accent flex w-full flex-col rounded-md px-1 py-0.5 text-left" onClick={() => navigate(docHref(src))}>
              <span className="truncate text-sm">{src.type === DAILY ? formatHuman(src.title) : displayTitle(src)}</span>
              {m.context && <span className="text-muted-foreground truncate text-xs">{m.context}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Instance title hook: "Mentions · <title>". */
export function useMentionsTitle(s: CardSettings): string {
  const index = useLinkIndex();
  const n = index.byId.get(String(s.target ?? ""));
  return n ? `Mentions · ${n.type === DAILY ? formatHuman(n.title) : displayTitle(n)}` : "Mentions";
}
