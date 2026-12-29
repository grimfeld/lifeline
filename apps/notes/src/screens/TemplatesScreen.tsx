import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { Badge, Button, Input, toast, useNarrow } from "@lifeline/ui";
import { createDocument, documentsOf, templatesFor, defaultTemplateFor, makeDefaultTemplate, useAllDocuments, useDocumentTypes, isVaultType, type DocumentTypeDef } from "@lifeline/core";
import { Plus } from "lucide-react";
import { JOURNAL_HREF, TEMPLATE } from "../domain/types";
import { journalDocHref, leadsTo } from "../domain/addresses";

/**
 * /app/journal/templates — the old Templates page, now Types' Templates tab
 * (ADR 0146); `#templates-<type>` is kept, so a link to one type's Templates
 * still lands on its section.
 */
export function OldTemplatesRedirect() {
  const { hash } = useLocation();
  return <Navigate to={leadsTo(`${JOURNAL_HREF}/templates${hash}`)} replace />;
}

/**
 * Types' Templates tab (`/app/journal/t?tab=templates`, ADR 0146) — every
 * Document type's own Templates (CONTEXT.md "Template"): the starting bodies a
 * new Day, Week, Note or Chapter can be made from. The one titled by the type
 * id is its default; a built-in's code template applies when it has none.
 * `#templates-<type>` scrolls to a type's own section — where the type
 * editor's "Templates" link lands. Each type's section is drawn in the
 * `bodied.map` below; its Templates are its `<li>` rows, each but the default
 * offering Make default (Core's `makeDefaultTemplate`: both titles change, or
 * neither does).
 */
export function TemplatesTab() {
  const navigate = useNavigate();
  const types = useDocumentTypes();
  const docs = useAllDocuments();
  const narrow = useNarrow();
  const [names, setNames] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  /** The Template just made default: its button goes, so its link takes the focus once the list shows it. */
  const madeDefault = useRef<string | null>(null);
  const links = useRef(new Map<string, HTMLAnchorElement>());
  useEffect(() => {
    const made = docs.find((d) => d.id === madeDefault.current);
    if (!made || made.title !== made.forType) return;
    madeDefault.current = null;
    links.current.get(made.id)?.focus();
  }, [docs, saving]); // `saving` too: the list may show the change before the save is reported.
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: "start" });
  }, [hash, types]);
  const bodied = useMemo(() => types.filter((t) => !t.internal && t.id !== TEMPLATE && t.titleRule !== "derived" && (isVaultType(t) || t.body !== "none")), [types]);

  async function add(t: DocumentTypeDef) {
    try {
      // Asked of the store, not of `docs`, which is empty until the store has been read: a second default would replace the first.
      const title = (names[t.id] ?? "").trim() || (templatesFor(t.id, await documentsOf(TEMPLATE)).length === 0 ? t.id : "");
      if (!title) return void toast.error("Name the template");
      const d = await createDocument({ type: TEMPLATE, title, body: t.builtIn ? (t.template ?? "") : "", fields: { forType: t.id } });
      setNames((n) => ({ ...n, [t.id]: "" }));
      navigate(journalDocHref(d.id));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  // One at a time: a second press before the first is saved would read the old titles.
  async function makeDefault(t: DocumentTypeDef, d: { id: string }) {
    setSaving(true);
    try {
      await makeDefaultTemplate(t.id, d.id);
      madeDefault.current = d.id;
    } catch (e) {
      toast.error(`Couldn't change the default: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-5">
      <p className="text-muted-foreground text-sm">Each kind of page has its own. A new one starts from the default; pick another when you make it.</p>
      {bodied.map((t) => {
        const mine = templatesFor(t.id, docs);
        const def = defaultTemplateFor(t.id, docs);
        return (
          <section key={t.id} id={`templates-${t.id}`} className="grid scroll-mt-4 gap-2 rounded-lg border p-3">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{t.label}</h2>
              {mine.length === 0 && <span className="text-muted-foreground shrink-0 text-xs">{t.builtIn && t.template ? "built-in default" : "starts empty"}</span>}
            </div>
            {mine.length > 0 && (
              <ul className="grid gap-1">
                {mine.map((d) => (
                  <li key={d.id} className="flex min-w-0 items-center gap-2">
                    <Link ref={(el) => void (el ? links.current.set(d.id, el) : links.current.delete(d.id))} to={journalDocHref(d.id)} className="min-w-0 flex-1 truncate text-sm hover:underline">
                      {d.title}
                    </Link>
                    {def?.id === d.id ? (
                      <Badge variant="secondary" className="shrink-0">
                        default
                      </Badge>
                    ) : (
                      <Button size={narrow ? "touch" : "xs"} variant="ghost" className="shrink-0" aria-label={`Make default: ${d.title}`} disabled={saving} onClick={() => void makeDefault(t, d)}>
                        Make default
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center gap-2">
              <Input
                className="h-8 min-w-0 flex-1"
                placeholder={mine.length === 0 ? `Default (named “${t.id}”), or a name` : "Another template's name"}
                value={names[t.id] ?? ""}
                onChange={(e) => setNames((n) => ({ ...n, [t.id]: e.target.value }))}
                onKeyDown={(e) => e.key === "Enter" && void add(t)}
                aria-label={`New template for ${t.label}`}
              />
              <Button size="sm" variant="outline" className="shrink-0" onClick={() => void add(t)}>
                <Plus /> Template
              </Button>
            </div>
          </section>
        );
      })}
    </div>
  );
}
