import { useEffect, useRef, useState, type RefObject } from "react";
import { useLocation } from "react-router";
import {
  aliasWrite,
  allDocuments,
  allDocumentTypes,
  allIntakes,
  appById,
  buildLinkIndex,
  canonicalName,
  buildSelectionMenu,
  documentTypeSync,
  getDocument,
  isLinkable,
  isModShortcut,
  linkTargets,
  moduleOfPath,
  closePeek,
  openPeek,
  patchDocument,
  peekStack,
  quickMake,
  removeDocument,
  rewriteBody,
  singularOf,
  useLinkIndexFresh,
  useDocumentTypes,
  useLinkIndex,
  writeLink,
  type Handoff,
  type LinkCandidate,
  type SelectionEntry,
} from "@lifeline/core";
import { LINK_MOVED, readBodySelection, SELECTION_EVENT, type BodySelection } from "@lifeline/editor";
import {
  Button,
  Checkbox,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  PhoneDock,
  Popover,
  PopoverContent,
  PopoverTrigger,
  toast,
  usePhone,
} from "@lifeline/ui";
import { Link2, TextSelect } from "lucide-react";

/** A selection that empties is let go after this long — long enough for the tap that opens the menu to land. */
const LINGER_MS = 400;

type Intake = ReturnType<typeof allIntakes>[number];

/** The Intake chosen, what it was handed, and the selection it came from. */
type Handing = { intake: Intake; handoff: Handoff; selection: BodySelection };

/** Why an Undo did nothing: the link it would take back has moved or changed since, or its Document is behind the Private lock. */
const UNDO_MOVED = "Couldn’t undo — the text has changed, or Private is locked";

/** "Link to…" lists at most this many Documents; typing narrows the rest. */
const SEARCH_LIMIT = 50;

/** A new alias as `aliasWrite` gives it: the target's Aliases Field, with the words added. */
type AliasWrite = { key: string; value: string[] };

/**
 * What the open menu shows: its groups; "Link to…"'s search; or, for a target
 * whose name the words are not, the link about to be written with the option
 * (off) to add the words as its alias.
 */
type Pane = { kind: "menu" } | { kind: "search" } | { kind: "alias"; target: LinkCandidate; alias: AliasWrite; add: boolean };

/** The name a link to this Document is written with, as it now stands: a title shared with another Document is written with its Folder. */
async function canonicalOf(id: string, title: string): Promise<string> {
  return canonicalName(buildLinkIndex(await allDocuments(), allDocumentTypes()), id) ?? title;
}

/**
 * Wrap the selection in a link to `canonical` where it was selected — in an
 * editor as one edit, in a rendered body through the store. Returns what
 * puts the words back — true when it did, false when the link is no longer
 * as written (the text moved or changed) and was left alone — or null when
 * the link could not be placed, saying so if an edit got there first.
 */
async function writeLinkAt(s: BodySelection, canonical: string): Promise<(() => Promise<boolean>) | null> {
  if (!s.placement) return null;
  const ed = s.editor;
  if (ed) {
    const w = writeLink(ed.body(), s.placement, canonical);
    if (!w) return null;
    const words = ed.body().slice(w.from, w.to);
    ed.replace(w.from, w.to, w.insert);
    return async () => {
      if (ed.body().slice(w.from, w.from + w.insert.length) !== w.insert) return false;
      ed.replace(w.from, w.from + w.insert.length, words);
      return true;
    };
  }
  const id = s.originId;
  const current = await getDocument(id);
  const before = typeof current?.body === "string" ? current.body : "";
  const w = writeLink(before, s.placement, canonical);
  if (!w) return null;
  if (!(await rewriteBody(id, before, w.body))) {
    toast.error(LINK_MOVED);
    return null;
  }
  return () => rewriteBody(id, w.body, before);
}

/**
 * An Intake whose Document is what the words name (`IntakeDef.links`): once
 * its dialog saves, the selection becomes a link to what it made, undone from
 * the toast while the link stands as written. The Document stays.
 */
async function linkMade(s: BodySelection, id: string) {
  const made = await getDocument(id);
  if (!made) return;
  const unlink = await writeLinkAt(s, await canonicalOf(id, made.title));
  if (!unlink) return;
  toast.success(`Linked to ${made.title}`, { action: { label: "Undo", onClick: () => void unlink().then((ok) => !ok && toast.error(UNDO_MOVED)) } });
}

/**
 * The **Selection menu** (CONTEXT.md, ADR 0086): selecting text in any
 * Document's body offers to link it to the Document it names, to make a
 * user-defined type's Document from it, or to hand it to an App's Intake,
 * grouped by where each lives. Opened by its trigger or
 * `Ctrl+.`, filtered by typing; the groups and their order are Core's
 * (`buildSelectionMenu`), this only draws them and acts.
 *
 * "Link to…" searches every Linkable Document; when the selected words are
 * not the picked one's name, the link is offered with "add as alias" (off).
 * Linking rewrites the body in place — in an editor as one undoable edit, in a
 * rendered body through the store — and the user stays on the page. An Intake
 * opens its App's dialog prefilled with the Handoff; nothing is written until
 * it saves. A user-defined type's Document is made at once instead (Core's
 * quick make): titled by the selection, linked from it when the type is
 * Linkable, opened in a Peek beside the page, and undone from the toast.
 *
 * On the desk the trigger floats just above the selection; on a phone it sits
 * in the dock (ADR 0064), clear of the system's own selection menu.
 *
 * Mounted on every page, so it only watches for a selection: what reads the
 * store is `SelectionOffer`, there while there is something to offer. The link
 * index held here would make every write anywhere re-read every Document.
 */
export function SelectionMenu() {
  const [sel, setSel] = useState<BodySelection | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pane, setPane] = useState<Pane>({ kind: "menu" });
  const [handing, setHanding] = useState<Handing | null>(null);
  // The last selection seen: opening the menu (or a tap on its trigger) may clear the live one.
  const last = useRef<BodySelection | null>(null);
  const shown = sel ?? (open ? last.current : null);

  useEffect(() => {
    let linger: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    const read = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = readBodySelection();
        clearTimeout(linger);
        if (next) {
          last.current = next;
          setSel(next);
        } else linger = setTimeout(() => setSel(null), LINGER_MS);
      });
    };
    // Ctrl+. opens the menu on the current selection, from the keyboard alone.
    const onKey = (e: KeyboardEvent) => {
      if (!isModShortcut(e, ".")) return;
      const now = readBodySelection();
      if (!now) return;
      e.preventDefault();
      clearTimeout(linger);
      last.current = now;
      setSel(now);
      setQuery("");
      setPane({ kind: "menu" });
      setOpen(true);
    };
    document.addEventListener("selectionchange", read);
    document.addEventListener(SELECTION_EVENT, read);
    window.addEventListener("scroll", read, true);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("selectionchange", read);
      document.removeEventListener(SELECTION_EVENT, read);
      window.removeEventListener("scroll", read, true);
      window.removeEventListener("keydown", onKey);
      clearTimeout(linger);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <>
      {shown && <SelectionOffer shown={shown} last={last} open={open} setOpen={setOpen} query={query} setQuery={setQuery} pane={pane} setPane={setPane} onHandoff={setHanding} />}
      {handing && (
        <handing.intake.dialog
          open
          onOpenChange={(o) => !o && setHanding(null)}
          handoff={handing.handoff}
          onSaved={handing.intake.links ? (id) => void linkMade(handing.selection, id) : undefined}
        />
      )}
    </>
  );
}

interface SelectionOfferProps {
  shown: BodySelection;
  last: RefObject<BodySelection | null>;
  open: boolean;
  setOpen: (open: boolean) => void;
  query: string;
  setQuery: (query: string) => void;
  pane: Pane;
  setPane: (pane: Pane) => void;
  onHandoff: (handing: Handing) => void;
}

/** The trigger and the menu for one selection. Its state is the parent's, which outlives it: an Intake's dialog stays once the menu has gone. */
function SelectionOffer({ shown, last, open, setOpen, query, setQuery, pane, setPane, onHandoff }: SelectionOfferProps) {
  const phone = usePhone();
  const { pathname } = useLocation();
  const index = useLinkIndex();
  // From the index, not by a read of its own: arriving after the rows, it would add the Link row above the one already chosen.
  const origin = index.byId.get(shown.originId);
  // Rows wait for the index: one arriving late would leave the menu's first choice on the row below it.
  const fresh = useLinkIndexFresh();
  const types = useDocumentTypes();

  const storedBody = typeof origin?.body === "string" ? origin.body : "";
  const groups = buildSelectionMenu<Intake>({
    text: shown.text,
    originId: shown.originId,
    body: shown.editor ? shown.editor.body() : storedBody,
    placement: shown.placement,
    index,
    typeLabel: (id) => {
      const def = documentTypeSync(id);
      return def && singularOf(def);
    },
    intakes: allIntakes(),
    userTypes: types
      .filter((t) => !t.builtIn && !t.internal)
      .map((t) => ({ id: t.id, title: singularOf(t), homeModule: t.homeModule, linkable: isLinkable(t) })),
    moduleOf: (appId) => appById(appId)?.module,
    appTitle: (appId) => appById(appId)?.title,
    currentModule: moduleOfPath(pathname),
    query,
  });

  function openChange(next: boolean) {
    if (next) {
      setQuery("");
      setPane({ kind: "menu" });
    }
    setOpen(next);
  }

  /** Add the selected words as the target's alias; returns how to take it back while it still stands as written. */
  function addAlias(targetId: string, alias: AliasWrite): () => Promise<void> {
    const before = index.byId.get(targetId)?.[alias.key];
    void patchDocument(targetId, { [alias.key]: alias.value });
    return async () => {
      const now = (await getDocument(targetId))?.[alias.key];
      if (JSON.stringify(now) === JSON.stringify(alias.value)) await patchDocument(targetId, { [alias.key]: before ?? [] });
    };
  }

  /**
   * Link the selection where it was selected, adding the words as the target's
   * alias when asked; Undo puts the words back while the link is still as
   * written, and takes the alias back too.
   */
  async function link(s: BodySelection, entry: { canonical: string; target: string; targetId: string }, alias?: AliasWrite) {
    const unlink = await writeLinkAt(s, entry.canonical);
    if (!unlink) return;
    const undoAlias = alias ? addAlias(entry.targetId, alias) : null;
    toast.success(`Linked to ${entry.target}`, {
      action: {
        label: "Undo",
        onClick: () =>
          void (async () => {
            if (!(await unlink())) toast.error(UNDO_MOVED);
            if (undoAlias) await undoAlias();
          })(),
      },
    });
  }

  /**
   * Quick make: the Document at once, the selection linked to it when its type
   * is Linkable, its Peek open. Undo takes both back and closes that Peek — but
   * never leaves a link to nothing: when the link is no longer as written, the
   * Document stays and the toast says why.
   */
  async function make(s: BodySelection, entry: Extract<SelectionEntry, { kind: "make" }>) {
    let made;
    try {
      made = await quickMake(entry.typeId, s.text);
    } catch (err) {
      toast.error(`Couldn’t make the ${entry.title}`, { description: err instanceof Error ? err.message : String(err) });
      return;
    }
    const unlink = entry.linkable ? await writeLinkAt(s, await canonicalOf(made.id, made.title)) : null;
    openPeek(made.id);
    const id = made.id;
    toast.success(`Made ${entry.title} ${made.title}`, {
      action: {
        label: "Undo",
        onClick: () =>
          void (async () => {
            if (unlink && !(await unlink())) return void toast.error(`${UNDO_MOVED}, so ${made.title} stays`);
            if (peekStack().includes(id)) closePeek();
            try {
              await removeDocument(id);
            } catch (e) {
              toast.error(`Couldn’t undo — ${e instanceof Error ? e.message : String(e)}`);
            }
          })(),
      },
    });
  }

  /** A Document picked from "Link to…": linked at once, unless the words could become its alias — then that is offered first. */
  function pick(target: LinkCandidate) {
    const s = last.current;
    const doc = index.byId.get(target.id);
    if (!s || !doc) return setOpen(false);
    const alias = aliasWrite(s.text, doc, documentTypeSync(doc.type));
    if (alias) return setPane({ kind: "alias", target, alias, add: false });
    setOpen(false);
    void link(s, { canonical: target.canonical, target: target.title, targetId: target.id });
  }

  function confirmAlias(p: Extract<Pane, { kind: "alias" }>) {
    const s = last.current;
    setOpen(false);
    if (s) void link(s, { canonical: p.target.canonical, target: p.target.title, targetId: p.target.id }, p.add ? p.alias : undefined);
  }

  function choose(entry: SelectionEntry<Intake>) {
    const s = last.current;
    setOpen(false);
    if (!s) return;
    if (entry.kind === "link") return void link(s, entry);
    if (entry.kind === "make") return void make(s, entry);
    if (entry.kind === "search") {
      setQuery("");
      setPane({ kind: "search" });
      setOpen(true);
      return;
    }
    onHandoff({ intake: entry.intake, handoff: { title: origin?.title || s.text.slice(0, 80), text: s.text, originId: s.originId }, selection: s });
  }

  // Keep the selection while pressing the trigger: its focus stays where it was.
  const keep = (e: { preventDefault: () => void }) => e.preventDefault();
  const targets = pane.kind === "search" ? linkTargets(index, shown.originId, query).slice(0, SEARCH_LIMIT) : [];
  const offer = (groups.length > 0 || query || pane.kind !== "menu") && (
    <Popover open={open} onOpenChange={openChange}>
      <PopoverTrigger asChild>
        <Button size="sm" variant={phone ? "outline" : "secondary"} className="shadow-sm" onMouseDown={keep} aria-label="Selection menu">
          <TextSelect /> Selection…
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Selection menu" align="start" side={phone ? "top" : "bottom"} className="w-72 max-w-[calc(100vw-2rem)] p-0">
        {pane.kind === "alias" ? (
          <div className="grid min-w-0 gap-3 p-3 text-sm">
            <p className="min-w-0">
              Link “{shown.text}” to <span className="font-medium">{pane.target.title}</span>
            </p>
            <label className="flex min-w-0 items-center gap-2">
              <Checkbox checked={pane.add} onCheckedChange={(v) => setPane({ ...pane, add: !!v })} className="shrink-0" />
              <span className="min-w-0">Also add “{shown.text}” as an alias</span>
            </label>
            <Button size="sm" autoFocus onClick={() => confirmAlias(pane)}>
              Link
            </Button>
          </div>
        ) : pane.kind === "search" ? (
          // Keyed apart from the menu's Command: reused, it would keep the menu's chosen row as
          // the input's aria-activedescendant, an id no longer on the page.
          <Command key="search" shouldFilter={false}>
            <CommandInput value={query} onValueChange={setQuery} placeholder="Link to…" aria-label="Search Documents" autoFocus />
            <CommandList>
              {fresh && <CommandEmpty>No Document matches.</CommandEmpty>}
              {fresh && targets.map((t) => (
                <CommandItem key={t.id} value={t.id} onSelect={() => pick(t)} className="min-w-0">
                  <Link2 className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  {t.subtitle && <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">{t.subtitle}</span>}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        ) : (
          <Command key="menu" shouldFilter={false}>
            <CommandInput value={query} onValueChange={setQuery} placeholder="Link or make…" aria-label="Filter" />
            <CommandList>
              {fresh && <CommandEmpty>Nothing matches.</CommandEmpty>}
              {fresh && groups.map((g) => (
                <CommandGroup key={g.id} heading={g.title}>
                  {g.entries.map((e) => (
                    <CommandItem key={e.key} value={e.key} onSelect={() => choose(e)} className="min-w-0">
                      {e.kind === "intake" ? (
                        e.intake.icon && <e.intake.icon className="size-4 shrink-0" />
                      ) : e.kind === "make" ? (
                        <TypeIcon type={e.typeId} />
                      ) : (
                        <Link2 className="size-4 shrink-0" />
                      )}
                      <span className="min-w-0 flex-1 truncate">{e.title}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );

  if (!offer) return null;
  if (phone) return <PhoneDock>{offer}</PhoneDock>;
  const top = shown.rect.top > 56 ? shown.rect.top - 40 : shown.rect.bottom + 8;
  const left = Math.min(Math.max(8, shown.rect.left), window.innerWidth - 140);
  return (
    <div className="fixed z-50" style={{ top, left }}>
      {offer}
    </div>
  );
}

/** A type's own icon, as the sidebar and the Vault show it. */
function TypeIcon({ type }: { type: string }) {
  const Icon = documentTypeSync(type)?.icon;
  return Icon ? <Icon className="size-4 shrink-0" /> : null;
}
