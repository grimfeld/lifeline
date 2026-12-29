import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router";
import { useOpenLinkRef, usePeekLinkRef } from "./openDocument";
import { Badge, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Input, Label, MiniMap, Sheet, SheetContent, SheetTitle, TagInput, Textarea, Tip, PageHeader, cn, toast, useNarrow } from "@lifeline/ui";
import {
  isLinkable,
  isModShortcut,
  documentPanels,
  basePath,
  displayTitle,
  documentToText,
  effectiveTags,
  extractProseTags,
  fieldsOfDocument,
  formatHuman,
  geoOf,
  inPrivateFolder,
  normalizeTag,
  openPeek,
  putDocument,
  removeDocument,
  restoreRole,
  roleDef,
  ROLES_KEY,
  singularOf,
  textToDocument,
  TitleTaken,
  useTagVocabulary,
  wearableRoles,
  withRoleFields,
  wornRoles,
  writeGeo,
  type Document,
  type DocumentTypeDef,
  type LinkIndex,
} from "@lifeline/core";
import { BookOpen, Code2, Shapes, Link2, MoreHorizontal, PanelRightClose, PanelRightOpen, Pencil, SlidersHorizontal, Table2, Trash2 } from "lucide-react";
import { MarkdownEditor } from "./MarkdownEditor";
import { bodyToEdit, createEchoes, noteStaged, noteWritten } from "./bodyEcho";
import { ReadTimer } from "./ReadTimer";
import { MarkdownView } from "./MarkdownView";
import { FieldsForm } from "./FieldsForm";
import { LinksPanel } from "./LinksPanel";
import { DocumentReports } from "./Reports";
import { LocalGraphPanel } from "./LocalGraphPanel";
import { draftedValues, settleDraft, type FieldDraft } from "./fieldDraft";
import { caughtUp, extended, initialSaveQueue, newest, notSaved, retryDelay, saveQueue, takenBack, toRetry, type Trails } from "./saveQueue";
import { KEEPS_TRYING, NotSavedLine } from "./NotSavedLine";
import { patchBody, tickTask, type BodyUpdate, type TaskPlace } from "./taskTick";

/** Whether the device has a connection, kept current. */
function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine !== false,
    () => true,
  );
}

export interface DocumentEditorProps {
  doc: Document;
  def: DocumentTypeDef | undefined;
  index: LinkIndex;
  autoFocus?: boolean;
  showPanel?: boolean;
  /** False when the host shows the links itself (the Journal's margin beside a Day, and a period's column): no panel and no toggle for one. */
  linksPanel?: boolean;
  /** The day a daylog fence defaults to (a daily note's date). */
  docDate?: string | null;
  /** Leave out the body's plain daylog block of `docDate`, in writing and reading mode: a Day's page draws that Daylog in its `banner` (ADR 0144). The text keeps it. */
  hideOwnDaylog?: boolean;
  /** What to do with an unresolved link the user opens. Default: offer what to make of it (`LinkOfferHost`). */
  onCreateUnresolved?: (name: string) => void;
  /** Called after delete (default: navigate to the type's Base). */
  onDeleted?: () => void;
  /** Extra toolbar content (an App's own actions). */
  toolbar?: React.ReactNode;
  /** A note under the header (an App's own hint). A function is given the body as it is being typed, ahead of the save. */
  banner?: React.ReactNode | ((body: string) => React.ReactNode);
  /** What a date-titled Document's header reads (default: the short date and the ISO date). */
  dateHeading?: React.ReactNode;
  /** Allow editing guarded fields through the form (the owning App's own editor). */
  allowGuarded?: boolean;
  /** Write the Document (default: putDocument). */
  save?: (next: Document) => Promise<unknown>;
  /** Delete the Document (default: removeDocument) — an App may cascade. */
  remove?: () => Promise<unknown>;
  /** Nothing but the title and the page: the Fields and Tags strip is left out (a Manuscript's Focus). */
  minimal?: boolean;
  /**
   * Nothing but the body's editor: no title, Fields, Tags, links panel or
   * modes, and no `⌘E` of its own — a Peek writing a body (ADR 0085), whose
   * frame draws the rest and owns the switch back to reading.
   */
  bodyOnly?: boolean;
  /** The body editor's accessible name (default "Body"): the heading it sits under, when it has one. */
  bodyLabel?: string;
}

/**
 * The generic editor over any Document (ADR 0018): title, the type's Fields
 * as a form, Tags, the markdown body (edit / reading / raw text modes), and
 * the links panel. Saves are debounced. Text mode shows the frontmatter
 * projection; edits to guarded fields there are reverted with a notice.
 */
export function DocumentEditor({ doc, def, index, autoFocus, showPanel = true, linksPanel = true, docDate = null, hideOwnDaylog = false, onCreateUnresolved, onDeleted, toolbar, banner, dateHeading, allowGuarded, save, remove: removeFn, minimal = false, bodyOnly = false, bodyLabel }: DocumentEditorProps) {
  const navigate = useNavigate();
  const narrow = useNarrow();
  const [panelOpen, setPanelOpen] = useState(showPanel);
  /** Narrow (a phone, a narrow Window): the panel is a right sheet, not a column — it starts closed whatever `showPanel` says. */
  const [panelSheet, setPanelSheet] = useState(false);
  const panelShown = narrow ? panelSheet : panelOpen;
  const togglePanel = () => (narrow ? setPanelSheet((o) => !o) : setPanelOpen((o) => !o));
  const [mode, setMode] = useState<"edit" | "read" | "text">("edit");
  /** Narrow: the Fields + Tags strip is folded away — in a narrow box the body is the point. */
  const [detailsOpen, setDetailsOpen] = useState(false);
  /**
   * The header recedes while the body is being written and comes back on a
   * scroll up or a blur (ADR 0021, amended 2026-09-05). Automatic rather than a
   * toggle: a focus button is one more control in the row it is trying to
   * empty, and a mode one can be stuck in without knowing. Editor behaviour, so
   * it applies at the desk too — a title pinned above the text is no more
   * wanted with a mouse (the caret band set that precedent).
   */
  const [quiet, setQuiet] = useState(false);
  // Leaving the body's editor at all — reading mode, raw text — brings the
  // header back: those modes unmount the editor, which would otherwise never
  // report the change and leave the header away with no way to ask for it.
  useEffect(() => setQuiet(false), [mode]);
  const [title, setTitle] = useState(doc.title);
  useEffect(() => setTitle(doc.title), [doc.title]);

  /** What was written and the store hasn't shown yet (`Trails`): only a new `updatedAt`, which every write stamps, says it has; the same one is a redraw. */
  const trails = useRef<Trails>({});
  const docRef = useRef(doc);
  if (docRef.current.updatedAt !== doc.updatedAt) trails.current = caughtUp(trails.current, doc);
  docRef.current = doc;
  // Kept in a ref: an App usually passes a fresh closure every render, and a
  // changing `write` used to re-run the unmount effect below on every render —
  // flushing (and syncing) mid-word instead of when the typing stops.
  const saveRef = useRef(save);
  saveRef.current = save;
  /** Pending edits not yet flushed. */
  const pending = useRef<Partial<Document>>({});
  const timer = useRef<number | null>(null);
  /** Our own bodies on their way through the store (see `body` below). */
  const echoes = useRef(createEchoes());
  /**
   * Where the queue stands (`saveQueue`): while a write is failing, the Not saved
   * yet line shows, and the write is tried again by itself or by its Try now. Offline isn't failing: the store
   * is the device's, so the Document is saved there.
   */
  const [queue, report] = useReducer(saveQueue, undefined, () => initialSaveQueue(navigator.onLine !== false));
  const writeSeq = useRef(0);
  /** The newest write that carried each field: one that failed never puts back what a later one wrote. */
  const carried = useRef<Record<string, number>>({});
  /** The write on its way, until it has settled, and whether an edit waits for it: never two at once. */
  const writing = useRef<Promise<void> | null>(null);
  const waiting = useRef(false);
  /** Failures since a write last landed: each makes the next try by itself wait longer (`retryDelay`). */
  const failures = useRef(0);
  /** The Document as the editor holds it: the stored one, with what the store hasn't shown yet and what isn't saved. */
  const held = () => ({ ...docRef.current, ...newest(trails.current), ...pending.current }) as Document;
  /** Whether the Document is being deleted, or was: a try after that would bring it back. */
  const removed = useRef(false);
  /** Whether the editor has gone (unmounted): a write failing after that has no line to show it. */
  const gone = useRef(false);
  const online = useOnline();
  useEffect(() => report({ type: "online", online }), [online]);
  const write = useCallback(async (next: Document) => {
    if (saveRef.current) await saveRef.current(next);
    else await putDocument(next as Document & { type: string });
  }, []);
  const flush = useCallback(() => {
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    if (removed.current || Object.keys(pending.current).length === 0) return;
    if (writing.current) {
      waiting.current = true;
      return;
    }
    const patch = pending.current;
    const next = { ...docRef.current, ...newest(trails.current), ...patch } as Document;
    pending.current = {};
    if (typeof next.body === "string") noteWritten(echoes.current, typeof docRef.current.body === "string" ? docRef.current.body : "", next.body);
    const id = ++writeSeq.current;
    for (const key of Object.keys(patch)) carried.current[key] = id;
    trails.current = extended(trails.current, docRef.current, patch);
    /** Sent once the editor had gone: nothing is left to try it again. */
    const lastTry = gone.current;
    report({ type: "start", id });
    const landed = () => {
      failures.current = 0;
      report({ type: "done", id });
    };
    const failed = (err: unknown) => {
      trails.current = takenBack(trails.current, patch);
      const back = toRetry(patch, id, carried.current);
      if (err instanceof TitleTaken) {
        // A title another Document has (a Place's, unique in every folder): never retried. The rest
        // goes back in the queue, the title field shows the stored one, and the toast offers the other.
        const { title: _taken, ...rest } = back;
        pending.current = { ...rest, ...pending.current };
        setTitle(docRef.current.title);
        toast.error(`Couldn’t rename it: ${err.message}`, { action: { label: `Open ${err.existing.title}`, onClick: () => openPeek(err.existing.id) } });
        // What else it carried is unsaved until the retry below lands; the title alone left nothing behind.
        report({ type: Object.keys(rest).length ? "fail" : "done", id });
        if (gone.current) flush();
        else if (Object.keys(pending.current).length) timer.current ??= window.setTimeout(flush, 500);
        return;
      }
      // A later write carried all of it: that one speaks for the Document now.
      if (Object.keys(back).length === 0) return report({ type: "done", id });
      // The edit goes back in the queue (under anything typed since) and is tried again by
      // itself, or sooner by Try now, the next change or leaving the Document.
      // No toast while the editor is open: the Not saved yet line says so, and stays
      // until a save lands. Once it is gone (the write leaving the Document made), no
      // line is left to say it, so the toast does.
      pending.current = { ...back, ...pending.current };
      if (lastTry) return void toast.error(`Couldn’t save — ${err instanceof Error ? err.message : String(err)}`);
      // On its way when the editor went: leaving still owes these words a last try.
      if (gone.current) return flush();
      report({ type: "fail", id });
      // A change typed meanwhile has its own save coming, sooner than this one.
      timer.current ??= window.setTimeout(flush, retryDelay(++failures.current));
    };
    writing.current = write(next).then(landed, failed).then(() => {
      writing.current = null;
      if (!waiting.current) return;
      waiting.current = false;
      flush();
    });
  }, [write]);
  const stage = useCallback(
    (patch: Partial<Document>, immediate = false) => {
      if (typeof patch.body === "string") noteStaged(echoes.current, patch.body);
      pending.current = { ...pending.current, ...patch };
      if (immediate) return flush();
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 500);
    },
    [flush],
  );
  useEffect(() => {
    gone.current = false;
    // Whatever waits is written as the page is hidden (it may be closed next), and tried
    // again at once when it is back in sight or the connection is.
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", flush);
      gone.current = true;
      flush();
    };
  }, [flush]);
  const failing = notSaved(queue);
  // The words are kept in the page alone while no save lands: the browser asks before closing it.
  useEffect(() => {
    if (!failing) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [failing]);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (bodyOnly) return;
    const onKey = (e: KeyboardEvent) => {
      // A dialog over this editor (a Peek writing its own body) has the key to itself.
      const dialog = e.target instanceof Element ? e.target.closest("[role=dialog]") : null;
      if (dialog && !dialog.contains(root.current)) return;
      if (isModShortcut(e, "e")) {
        e.preventDefault();
        setMode((m) => (m === "read" ? "edit" : "read"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bodyOnly]);

  const openRef = useOpenLinkRef(index, onCreateUnresolved);
  const peekRef = usePeekLinkRef(index);
  const context = useMemo(() => ({ docDate, hideOwnDaylog, openRef, peekRef }), [docDate, hideOwnDaylog, openRef, peekRef]);

  const stored = typeof doc.body === "string" ? doc.body : "";
  /** The text the editor works on: our own writes coming back are not news (`bodyEcho`). */
  const body = bodyToEdit(echoes.current, stored, typeof pending.current.body === "string");
  const hasBody = (def?.body ?? "optional") !== "none";
  // Typing alone renders nothing here (the edit waits in a ref): a banner that reads the body asks for it.
  const liveBanner = typeof banner === "function";
  const [, setKeystrokes] = useState(0);
  // A worn Role's Fields (ADR 0069) sit beside the type's own, everywhere the type's would.
  const fields = useMemo(() => fieldsOfDocument(doc, def), [doc, def]);
  const textDef = useMemo(() => withRoleFields(doc, def), [doc, def]);
  const worn = wornRoles(doc);
  const wearable = wearableRoles(doc, def);
  const currentRoles = Array.isArray(doc[ROLES_KEY]) ? (doc[ROLES_KEY] as string[]) : [];
  function putOnRole(roleId: string) {
    stage({ [ROLES_KEY]: [...currentRoles, roleId] } as Partial<Document>, true);
  }
  /** Taking a Role off drops its own Fields; the toast's Undo puts them back. */
  function takeOffRole(roleId: string) {
    const role = roleDef(roleId);
    if (!role) return;
    const own = new Set((def?.fields ?? []).map((f) => f.key));
    const dropped: Record<string, unknown> = {};
    const patch: Record<string, unknown> = { [ROLES_KEY]: currentRoles.filter((r) => r !== roleId) };
    for (const f of role.fields) {
      if (own.has(f.key)) continue;
      if (doc[f.key] !== undefined) dropped[f.key] = doc[f.key];
      patch[f.key] = undefined;
    }
    stage(patch as Partial<Document>, true);
    toast.success(`No longer ${/^[aeiou]/i.test(role.label) ? "an" : "a"} ${role.label}`, { action: { label: "Undo", onClick: () => void restoreRole(doc.id, roleId, dropped) } });
  }
  /**
   * The header's controls come from the type (ADR 0045), so a Document is
   * never offered a control that can do nothing for it:
   * - raw "frontmatter + body as text" is just the body when the type declares
   *   no visible Field, and the editor below is already that;
   * - the links panel is backlinks and the local graph, which a type that is
   *   not a wikilink target (a Template) has none of.
   */
  const hasFields = fields.some((f) => !f.hidden);
  const hasPanel = linksPanel && (isLinkable(def) || !!def?.locatable);
  /**
   * What the form has typed and the stored Document has not caught up with:
   * shown over the stored values, or a controlled input snaps back to the old
   * value until the debounced save comes back and eats the keys typed meanwhile.
   */
  const [fieldDraft, setFieldDraft] = useState<FieldDraft>({});
  useEffect(() => setFieldDraft((d) => settleDraft(d, doc)), [doc]);
  const fieldValues = useMemo(() => draftedValues(fields, doc, fieldDraft), [doc, fields, fieldDraft]);
  const changeFields = (next: Record<string, unknown>) => {
    const changed: FieldDraft = {};
    for (const [k, v] of Object.entries(next)) if (v !== fieldValues[k]) changed[k] = v;
    setFieldDraft((d) => ({ ...d, ...changed }));
    stage(changed as Partial<Document>);
  };

  async function commitTitle() {
    if (def?.titleRule === "date" || def?.titleRule === "derived") return;
    // Against the title as it will be saved: one typed back while its rename waits must replace that.
    const heldTitle = held().title;
    if (title.trim() && title.trim() !== heldTitle) stage({ title: title.trim() }, true);
    else setTitle(heldTitle);
  }

  async function remove() {
    flush();
    while (writing.current) await writing.current;
    removed.current = true;
    try {
      if (removeFn) await removeFn();
      else await removeDocument(doc.id);
    } catch (err) {
      removed.current = false;
      flush();
      toast.error(`Couldn’t delete “${displayTitle(doc, def)}” — ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    toast.success(`“${displayTitle(doc, def)}” deleted`);
    if (onDeleted) onDeleted();
    else navigate(basePath(doc.type));
  }

  const coords = useMemo(() => geoOf(doc, def), [doc, def]);
  const geoKey = typeof def?.locatable === "string" ? def.locatable : undefined;

  // Tags (ADR 0014): the chip row edits the explicit list; prose #tags are read-only here (edit them in the text).
  const proseTags = useMemo(() => extractProseTags(body), [body]);
  const explicitTags = useMemo(() => doc.tags.filter((t) => !proseTags.includes(t)), [doc.tags, proseTags]);
  const tagSuggestions = useTagVocabulary().map((v) => v.tag);

  // Text mode: the frontmatter projection.
  const [text, setText] = useState("");
  const codec = useMemo(
    () => ({
      linkName: (id: string) => {
        const d = index.byId.get(id);
        return d ? displayTitle(d) : undefined;
      },
      resolveLink: (name: string) => {
        const r = index.resolve(name);
        return r.kind === "doc" ? r.id : undefined;
      },
    }),
    [index],
  );
  useEffect(() => {
    if (mode === "text") setText(documentToText(held(), textDef, codec));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-serialise only on switching into text mode; while in it, the text is the person's
  }, [mode]);
  function commitText() {
    const { patch, rejected } = textToDocument(text, held(), textDef, codec);
    if (rejected.length > 0) toast.message(`Guarded fields kept as they were: ${rejected.join(", ")}`);
    // Raw text speaks for every Field; a draft left over from the form would hide what it wrote.
    setFieldDraft({});
    stage(patch as Partial<Document>, true);
  }

  const unsaved = failing ? { onTryNow: flush } : null;
  /**
   * Says Not saved yet to a screen reader: mounted from the start and filled while a save fails,
   * since a live region that mounts already filled may never be announced. The words stay the same
   * between tries, so it is said once. The line is what shows.
   */
  const saveStatus = (
    <div role="status" data-save-status="" className="sr-only">
      {unsaved ? `Not saved yet. ${KEEPS_TRYING}` : ""}
    </div>
  );
  const editor = (
    <MarkdownEditor
      notSaved={unsaved}
      value={body}
      onChange={(next) => {
        stage({ body: next, tags: effectiveTags(explicitTags, next) });
        if (liveBanner) setKeystrokes((n) => n + 1);
      }}
      index={index}
      context={context}
      autoFocus={autoFocus}
      onQuietChange={setQuiet}
      label={bodyLabel}
      placeholder="Write… [[ links any Document, #tags, ```daylog for the day's facts"
    />
  );
  /** The text as it is now, typing not yet saved included (the editor stages each keystroke). */
  const latestBody = (): string => {
    if (typeof pending.current.body === "string") return pending.current.body;
    if (echoes.current.editor !== null) return echoes.current.editor;
    return typeof docRef.current.body === "string" ? docRef.current.body : "";
  };
  // A task ticked while reading changes that line alone, as a keystroke would; a page in Private is left as it is.
  // Worked out from the text as it is when written: once this editor is gone (or shows another
  // Document), its Undo patches the stored body instead, and nothing else of the Document.
  const id = doc.id;
  const writeBody = async (update: BodyUpdate): Promise<void> => {
    if (gone.current || docRef.current.id !== id) return patchBody(id, update);
    const was = latestBody();
    const next = update(was);
    if (next === null) return;
    // The tags the page has now (an Undo comes later than its tick), less those its text gives it.
    const tags = Array.isArray(pending.current.tags) ? pending.current.tags : docRef.current.tags;
    const inText = extractProseTags(was);
    stage({ body: next, tags: effectiveTags(tags.filter((t) => !inText.includes(t)), next) }, true);
    setKeystrokes((k) => k + 1);
  };
  const onToggleTask = inPrivateFolder(doc.folder) ? undefined : (at: TaskPlace) => void tickTask(at, writeBody);
  if (bodyOnly) {
    return (
      // Names the Document, so selecting in its body can open the Selection menu (ADR 0086).
      <div ref={root} className="flex min-h-0 flex-1 flex-col" data-origin={doc.id}>
        {editor}
        {saveStatus}
      </div>
    );
  }

  const Icon = def?.icon;
  const label = def ? singularOf(def) : doc.type;
  /** The right-hand panel's contents: a column on the desktop, a sheet on a phone. */
  const panel = (
    <>
      {!narrow && (
        <div className="text-muted-foreground mb-2 flex items-center gap-1 text-xs">
          <Link2 className="size-3" /> ⌘-click a link to open it
        </div>
      )}
      {coords && (
        <div className="mb-3">
          <MiniMap
            lat={coords.lat}
            lon={coords.lon}
            color="var(--chart-green)"
            onMove={(lat, lon) => {
              if (geoKey) stage({ [geoKey]: writeGeo({ lat, lon }) }, true);
            }}
            onExpand={() => navigate(`/map?focus=${doc.type}/${doc.id}`)}
          />
        </div>
      )}
      <div className="mb-3 empty:hidden">
        <DocumentReports index={index} def={def} docId={doc.id} />
      </div>
      <div className="mb-3">
        <LocalGraphPanel docId={doc.id} index={index} onOpen={openRef} />
      </div>
      {documentPanels().map((p) => {
        const Panel = p.component;
        return (
          <div key={`${p.appId}/${p.id}`} className="mb-3">
            <Panel doc={doc} index={index} />
          </div>
        );
      })}
      <LinksPanel docId={doc.id} index={index} onOpen={openRef} />
    </>
  );
  return (
    <div ref={root} className="flex h-full min-h-0">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Collapsed rather than unmounted: the title Input keeps its state, and
            a height transition is what stops the text jumping under the caret. */}
        <div
          className={cn(
            "flex flex-wrap items-center gap-2 overflow-hidden border-b px-3 py-2 transition-[max-height,opacity,padding] duration-200 cq-md:flex-nowrap cq-md:px-4",
            quiet ? "max-h-0 border-b-0 py-0 opacity-0" : "max-h-40 opacity-100",
          )}
          // Collapsed chrome must leave the tab order too, or Tab walks into
          // controls nobody can see. `inert` does both halves (React 19).
          inert={quiet}
        >
          {Icon && <Icon className="text-muted-foreground size-4 shrink-0" />}
          {def?.titleRule === "date" ? (
            <PageHeader
              className="contents"
              title={
                dateHeading ?? (
                  <>
                    {formatHuman(doc.title)} <span className="text-muted-foreground text-sm font-normal">{doc.title}</span>
                  </>
                )
              }
            />
          ) : def?.titleRule === "derived" ? (
            <PageHeader className="contents" title={displayTitle(doc, def)} />
          ) : (
            <Input
              className="max-w-md border-transparent px-1 text-lg font-semibold tracking-tight shadow-none focus-visible:border-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => void commitTitle()}
              onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
              aria-label="Title"
            />
          )}
          <Badge variant="secondary" className="shrink-0 cursor-pointer cq-max-md:hidden" title={`Open the ${def?.label ?? doc.type} Base`} onClick={() => navigate(basePath(doc.type))}>
            {label}
          </Badge>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1 cq-max-md:basis-full cq-md:flex-nowrap">
            {toolbar}
            <Tip label="Fields and tags">
              <Button size="icon" variant="ghost" className={cn("cq-md:hidden", detailsOpen && "bg-accent")} onClick={() => setDetailsOpen((o) => !o)}>
                <SlidersHorizontal />
              </Button>
            </Tip>
            {hasBody && (
              <Tip label={mode === "read" ? "Edit (⌘E)" : "Reading mode (⌘E)"}>
                <Button size="icon" variant="ghost" onClick={() => setMode((m) => (m === "read" ? "edit" : "read"))}>
                  {mode === "read" ? <Pencil /> : <BookOpen />}
                </Button>
              </Tip>
            )}
            {hasFields && (
              <Tip label="Raw text">
                <Button size="icon" variant="ghost" className={cn(mode === "text" && "bg-accent")} onClick={() => setMode((m) => (m === "text" ? "edit" : "text"))}>
                  <Code2 />
                </Button>
              </Tip>
            )}
            {hasPanel && (
              <Tip label="Toggle links panel">
                <Button size="icon" variant="ghost" className={cn(narrow && panelShown && "bg-accent")} onClick={togglePanel}>
                  {panelShown ? <PanelRightClose /> : <PanelRightOpen />}
                </Button>
              </Tip>
            )}
            <DropdownMenu>
              <Tip label="More">
                <DropdownMenuTrigger asChild>
                  <Button size="icon" variant="ghost">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
              </Tip>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => navigate(basePath(doc.type))}>
                  <Table2 /> Open {def?.label ?? "Base"}
                </DropdownMenuItem>
                {wearable.map((r) => (
                  <DropdownMenuItem key={`on-${r.id}`} onClick={() => putOnRole(r.id)}>
                    <Shapes /> Also {/^[aeiou]/i.test(r.label) ? "an" : "a"} {r.label}
                  </DropdownMenuItem>
                ))}
                {worn.map((r) => (
                  <DropdownMenuItem key={`off-${r.id}`} onClick={() => takeOffRole(r.id)}>
                    <Shapes /> Not {/^[aeiou]/i.test(r.label) ? "an" : "a"} {r.label}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuItem variant="destructive" onClick={() => void remove()}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {typeof banner === "function" ? banner(body) : banner}
        {mode === "text" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2 p-3 cq-md:p-4">
            <Textarea aria-label="Document text" className="min-h-0 flex-1 resize-none font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setMode("edit")}>
                Cancel
              </Button>
              <Button size="sm" onClick={() => { commitText(); setMode("edit"); }}>
                Apply
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className={cn("grid gap-2 border-b px-3 py-2 cq-md:px-4", !detailsOpen && "cq-max-md:hidden", minimal && "hidden")}>
              {fields.some((f) => !f.hidden) && (
                <FieldsForm def={{ fields }} value={fieldValues} allowGuarded={allowGuarded} onChange={changeFields} />
              )}
              <div className="grid gap-1">
                <Label htmlFor="doc-tags" className="text-muted-foreground text-xs">
                  Tags
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  <TagInput
                    id="doc-tags"
                    className="min-w-48 flex-1"
                    value={explicitTags}
                    onChange={(next) => stage({ tags: effectiveTags(next, body) }, true)}
                    suggestions={tagSuggestions}
                    normalize={normalizeTag}
                    placeholder="Add tag…"
                  />
                  {proseTags.length > 0 && (
                    <span className="text-muted-foreground inline-flex items-center gap-1 text-xs" title="Written in the text — edit them there">
                      in text: {proseTags.map((t) => `#${t}`).join(" ")}
                    </span>
                  )}
                </div>
              </div>
            </div>
            {hasBody && (
              // Names the Document, so selecting in its body — read or edited — can hand the passage off (ADR 0073).
              <div className="flex min-h-0 flex-1 flex-col px-3 cq-md:px-4" data-origin={doc.id}>
                {mode === "read" ? (
                  <>
                    <div className="min-h-0 flex-1 overflow-y-auto py-3" onDoubleClick={() => setMode("edit")}>
                      <MarkdownView body={body} index={index} docDate={docDate} hideOwnDaylog={hideOwnDaylog} onToggleTask={onToggleTask} />
                    </div>
                    {/* Reading a Writing aloud is a Talk (CONTEXT.md), and the clock
                        is what you want while giving one. Declared by the type, so
                        reading mode needs to know nothing about Writings. */}
                    {def?.readTimer && <ReadTimer />}
                  </>
                ) : (
                  editor
                )}
              </div>
            )}
          </>
        )}
        {/* With no body editor showing (reading mode, raw text, a type with no body), the line sits at the page's foot itself. */}
        {unsaved && !(hasBody && mode === "edit") && <NotSavedLine onTryNow={unsaved.onTryNow} className="px-3 cq-md:px-4" />}
        {saveStatus}
      </div>
      {/* Not merely CSS-hidden on a phone: the sheet below holds the same panel, and mounting both
          would run every App's document panel twice. */}
      {hasPanel && panelOpen && !narrow && <aside className="w-80 min-w-0 shrink-0 overflow-x-hidden overflow-y-auto border-l p-3 cq-max-md:hidden">{panel}</aside>}
      {/* Narrow: the same panel as a right sheet — there is no width for a column, and
          the links, the local graph and an App's own panels are not desk-only (ADR 0021). */}
      <Sheet open={hasPanel && narrow && panelSheet} onOpenChange={setPanelSheet}>
        <SheetContent side="right" aria-describedby={undefined} className="w-[85%] max-w-sm overflow-hidden">
          <SheetTitle>Links</SheetTitle>
          {/* Opening a link navigates, which remounts the editor (keyed by Document) — the sheet goes with it. */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3">{panel}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
