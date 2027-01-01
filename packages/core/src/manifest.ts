import type * as React from "react";
import type { SchedulableProvider } from "./contracts/schedulable";
import type { TimedProvider } from "./contracts/timed";
import type { DaylogProvider } from "./contracts/daylog";
import type { LoggableProvider } from "./contracts/loggable";
import type { TallyingDef } from "./contracts/tallying";
import type { RecallableDef } from "./contracts/recallable";
import type { IntakeDef } from "./contracts/intake";
import type { CardSettings, CardSettingsSchema } from "./cards";
import type { Document, DocumentTypeDef, FieldOption } from "./documents/types";
import type { LinkIndex } from "./documents/links";
import type { RoleDef } from "./documents/roles";

/**
 * A panel an App adds to the side of every open Document in the Vault
 * (ADR 0032: the Bible App's unlinked references). Rendered under the
 * Local graph and links; returns null when it has nothing to say.
 */
export interface DocumentPanelDef {
  id: string;
  component: React.ComponentType<{ doc: Document; index: LinkIndex }>;
  /** Also drawn by Core's Peek, below the body (ADR 0137). Left out, the panel stays editor-only. */
  peek?: boolean;
}

/**
 * A local-only Dexie table an App keeps beside the Document store (ADR 0017:
 * a Source's fetch cache). Names start with "_"; never synced.
 */
export interface CollectionDef {
  name: string;
  /** Extra Dexie indexes beyond the standard "id, updatedAt, deleted". */
  indexes?: string[];
}

/**
 * A hand-written Module layout with routes of its own (ADR 0057). The word is
 * left over from ADR 0012's Frames, which ADR 0057 retired: today it is only
 * how the Vault — the Note-taking Module's layout — is mounted, under a Module
 * whose `home` is this `path`.
 */
export interface FrameDef {
  id: string;
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  /** URL root, e.g. "/notes". Every screen of this frame is routed below it. */
  path: string;
  /** The layout's own sidebar. */
  sidebar: React.ComponentType;
  /** Where the bare root path lands, relative to `path`; absent when a screen of its own sits at the root (the Vault's landing). */
  home?: string;
}

export const DASHBOARD_FRAME = "dashboard";
export const VAULT_FRAME = "vault";

/**
 * A Module (ADR 0057): **the thing the user opens** — a product over one
 * domain, with its own layout and navigation. Core owns the list, the titles
 * and the order; an App names the one Module it belongs to, and the Module
 * arranges what its Apps supply while the Apps keep ownership of their types.
 *
 * A Module scopes chrome — which Modules stand on a Workspace's Rail, its own
 * embedded Surfaces, the capture sheet — never data (that is separation, ADR
 * 0048) and never a general Surface, the Bases or the palette. An App naming
 * no Module has no destination of its own (the Calendar App, whose Events live
 * on the general time Surfaces).
 */
export interface ModuleDef {
  id: string;
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  /**
   * Where the Module lands, when it is not `/module/<id>`: a Module whose
   * layout is a hand-written frame (Note-taking's is the Vault) lives under
   * that frame's path.
   */
  home?: string;
}

/** Core's Modules, in Rail order. A Workspace takes a set of these (ADR 0057). */
export const MODULES: ModuleDef[] = [
  { id: "house", title: "House" },
  // The Projects Module (ADR 0060): Tasks and Projects. Its id predates the name
  // and stays, since Workspaces and Phone bars already store it.
  { id: "tasks", title: "Projects" },
  { id: "culture", title: "Culture" },
  { id: "money", title: "Money" },
  // Writing splits by what is written (ADR 0068): the Journal has its own
  // interface, and the Vault is Core's raw editor, no Module's layout. Notes is
  // the shelf of Sources, keeping the old Note-taking id because Workspaces and
  // Phone bars store it.
  { id: "journal", title: "Journal" },
  // World (ADR 0128, after ADR 0113): the people and places of my life. It was
  // People and keeps that id, because Workspaces and Phone bars store it.
  { id: "people", title: "World" },
  { id: "notes", title: "Notes" },
  { id: "research", title: "Research" },
  { id: "manuscript", title: "Manuscript" },
  // Thoughts (ADR 0068): what comes straight out of my head, with no Source.
  { id: "thoughts", title: "Thoughts" },
  { id: "progress", title: "Progress" },
  // Knowledge (ADR 0073): retention over every Recallable type, in Topics. It
  // keeps the Languages id because Workspaces and Phone bars store it.
  { id: "languages", title: "Knowledge" },
];

/**
 * A **fold** on the capture sheet: one listed entry standing for several
 * capture Commands that are the same act on sibling types, or on one type's
 * templates (CONTEXT.md "Capture sheet"). It only routes — picking a member
 * opens that App's own dialog, so each App keeps its type and its form.
 *
 * Core's, like the Modules: an App names the fold it sits under and cannot
 * invent one, or the sheet would grow menus inside menus.
 */
export interface FoldDef {
  id: string;
  title: string;
}

export const FOLDS: FoldDef[] = [
  { id: "culture.add", title: "Add to Culture…" },
  { id: "culture.done", title: "Mark done…" },
  { id: "culture.next", title: "Next part of…" },
  { id: "calendar.today", title: "Add today…" },
];

export function foldById(id: string | undefined): FoldDef | undefined {
  return FOLDS.find((f) => f.id === id);
}

/** A Module's landing route. */
export function moduleHome(m: ModuleDef): string {
  return m.home ?? `/module/${m.id}`;
}

export function moduleById(id: string | undefined): ModuleDef | undefined {
  return id ? MODULES.find((m) => m.id === id) : undefined;
}

/**
 * A Core Surface: a fixed, hand-written page over many types through a
 * Contract (CONTEXT.md "Surface"). The list is Core's, as the Modules are;
 * the pages themselves are the shell's, and so are the icons — `SURFACE_ICONS`
 * sits beside `MODULE_ICONS` so Core keeps no view dependency for the sake of
 * a sidebar row or a bar slot.
 *
 * It exists because the Phone bar and its picker need to enumerate Surfaces
 * (ADR 0053), and until then they were five hardcoded `NavLink`s in the
 * sidebar — the only one of the five kinds of page with nothing behind it.
 */
export interface SurfaceDef {
  id: string;
  title: string;
  path: string;
}

/** Core's Surfaces, in sidebar order. */
export const SURFACES: SurfaceDef[] = [
  { id: "calendar", title: "Calendar", path: "/calendar" },
  { id: "map", title: "Map", path: "/map" },
  { id: "graph", title: "Graph", path: "/graph" },
];

export function surfaceById(id: string | undefined): SurfaceDef | undefined {
  return id ? SURFACES.find((s) => s.id === id) : undefined;
}

/**
 * One slot of the **Phone bar** (ADR 0053): a tagged reference to any
 * destination the sidebar offers, never a bare route — a route cannot say
 * which object it came from, and the slot has to know in order to find its
 * title, its icon, and whether the thing still exists.
 *
 * `label` overrides the referent's title for this slot alone. The cell is
 * about 78px at `text-[10px]`, and the sidebar's names are not written for it:
 * the Module titled "Note-taking" is "Notes" on a bar. It lives on the slot
 * rather than on the thing pointed at because a phone-sized label is a fact
 * about the bar, not about the Screen the desk shares.
 */
export type BarSlotKind = "module" | "surface" | "screen" | "appScreen";

export interface BarSlot {
  kind: BarSlotKind;
  id: string;
  label?: string;
}

export interface AppScreenDef {
  id: string;
  title: string;
  /** Route path: under /app/ for dashboard screens, under the frame's path otherwise (e.g. "chores", "n/:id"). */
  path: string;
  /** Frame the screen lives in; default "dashboard". */
  frame?: string;
  /**
   * Or: its whole address, taken as it is, for a screen shown as a place of
   * Core's rather than on a page of its own: the Calendar App's Events, at
   * `/calendar/events` (ADR 0152). The place routes it; the shell doesn't.
   */
  route?: string;
  icon?: React.ComponentType<{ className?: string }>;
  component: React.ComponentType;
  /** Routed but not listed in the sidebar/palette (detail pages such as "stats/:id"). */
  hidden?: boolean;
}

/** Props every Card component receives (ADR 0008). */
export interface CardProps {
  /** Resolved instance settings (defaults filled in). */
  settings: CardSettings;
  /** Opens this instance's configure dialog — for "unavailable, reconfigure" states. */
  configure: () => void;
}

export interface CardDef {
  id: string;
  title: string;
  description?: string;
  component: React.ComponentType<CardProps>;
  /** Grid units (12-column grid, row height ~40px). */
  defaultSize: { w: number; h: number };
  minSize?: { w: number; h: number };
  /** Per-instance settings schema; absent = not configurable. */
  settings?: CardSettingsSchema;
  /**
   * The Card lists many items and obeys Tag filters (ADR 0014): it gains an
   * optional `tags` setting and is wrapped in the Screen's filter. Single-
   * entity Cards leave this unset and ignore filters. Use cardSchema(def)
   * for the effective schema.
   */
  tagFilterable?: boolean;
  /**
   * Title of one instance given its settings ("Push-ups", "Nightstand · Books").
   * Called as a React hook (inside a per-instance component), so it may use
   * the App's live-query hooks. Return "" to fall back to `title`.
   */
  instanceTitle?: (settings: CardSettings) => string;
}

export interface CommandCtx {
  navigate: (path: string) => void;
  /**
   * Called by a Command run from the palette to keep it open, its query
   * cleared and focused, instead of closing — for a Command that leads into
   * the palette's own input ("Go to date…" then reads the date inline). Call it
   * before `run` first awaits. Absent where nothing stays open to type into.
   */
  keepPalette?: () => void;
  /** What the palette's inline line understood, for a Command with no dialog that asks its own form (a Macro). */
  initial?: Record<string, unknown>;
}

/**
 * Value shapes a Command argument takes. `json` is a structured value whose shape `hint` spells out (a Task's recurrence);
 * `rows` is a list of records, each checked against the argument's own `of` signature (a Receipt's Lines, ADR 0075).
 */
export type CommandArgKind = "text" | "longtext" | "number" | "boolean" | "date" | "time" | "select" | "multiselect" | "list" | "link" | "links" | "json" | "rows";

/** One argument of a Command's signature (CONTEXT.md "Command"). */
export interface CommandArg {
  key: string;
  label: string;
  kind: CommandArgKind;
  required?: boolean;
  /** select / multiselect. */
  options?: FieldOption[];
  /** link / links: the Document type (or family) each id must belong to. */
  linkType?: string | string[];
  /** link / links: the Role (ADR 0069) the Document must play; wins over `linkType`. */
  linkRole?: string;
  /** What the value means, for a caller with no dialog to look at — an agent (ADR 0062). */
  hint?: string;
  /** rows: the signature every row is checked against. */
  of?: CommandArg[];
  /** list / multiselect / rows: most values an agent may send, where the MCP default (50) is too few (issue #481). */
  maxValues?: number;
}

/** What a headless Command run reports back: a sentence, and the Document it made or changed. */
export interface CommandResult {
  message: string;
  id?: string;
  /** What a read-only Command (`CommandDef.readOnly`) answers with, as plain data (ADR 0115). */
  data?: unknown;
}

/** What an inline Command offers for the query it read (ADR 0088): the row's label, saying what it understood, and what picking it does. */
export interface InlineOffer {
  label: string;
  run: (ctx: CommandCtx) => void | Promise<void>;
}

/** An outside agent calling through MCP (ADR 0115): `name` is the client's own, from its registration, when it gave one. */
export interface InvokeAgent {
  name?: string;
}

/** Who runs a headless Command (ADR 0115): `agent` when an outside agent calls it through MCP, so an App may treat what it makes as a draft, not chosen. A Macro run by an agent hands it to every step. */
export interface InvokeContext {
  agent?: InvokeAgent;
  /**
   * The Documents whoever runs it may see (the agent wall, ADR 0114): a link
   * argument names only these, by name, alias or id, so one outside them is
   * refused as unknown and never named. Absent, every Document.
   */
  sees?: (doc: Document) => boolean;
}

/**
 * What a Command's dialog receives. `initial` holds the raw argument values
 * (keyed like the Command's `args`, the shapes `readCommandArgs` reads: text,
 * ids for links, option values, lists as arrays) that the palette's inline line
 * understood; the dialog opens holding them. Optional both ways: a dialog that
 * ignores `initial` opens empty, so a Command converts when its turn comes.
 */
export interface CommandDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: Record<string, unknown>;
}

export interface CommandDef {
  id: string;
  title: string;
  keywords?: string[];
  icon?: React.ComponentType<{ className?: string }>;
  /** Immediate action. Ignored when `dialog` is set. */
  run?: (ctx: CommandCtx) => void | Promise<void>;
  /** Dialog opened when the command is picked. */
  dialog?: React.ComponentType<CommandDialogProps>;
  /**
   * A capture command leaves one new record in seconds, without going
   * anywhere (CONTEXT.md "Command"). Listed in the phone's capture sheet and
   * ranked first in the palette. Starting something live is not capture.
   */
  capture?: boolean;
  /**
   * Whether running it takes the user somewhere, so as a Macro's step it must
   * come last (ADR 0092). Left out, a Command with only `run` — no dialog, no
   * headless form — is taken to navigate (`commandNavigates`).
   */
  navigates?: boolean;
  /**
   * The Core fold (`FOLDS`) this capture Command sits under on the capture
   * sheet: not listed in its group, reached through the fold's picker, still
   * pinnable and in the palette (CONTEXT.md "Capture sheet").
   */
  fold?: string;
  /** What the fold's picker calls this Command ("Film or series"). Falls back to the title. */
  foldLabel?: string;
  /**
   * The argument signature — what the dialog collects, declared as data so a
   * caller without the dialog can supply it. Paired with `invoke`.
   */
  args?: CommandArg[];
  /**
   * The same operation run headless with `args` already collected (ADR 0062):
   * no UI, no navigation — the App's own operation, so its invariants hold
   * whoever calls. Throws with a readable message on bad input.
   */
  invoke?: (args: Record<string, unknown>, ctx?: InvokeContext) => Promise<CommandResult>;
  /**
   * `invoke` returns the id of the Document it made or changed (`CommandResult.id`),
   * so a later step of a Macro may take it as a link (ADR 0092). Declared, not
   * guessed: a Command that leaves no Document (setting a mood) leaves it out.
   */
  returnsDocument?: boolean;
  /**
   * `invoke` only reads (ADR 0115): it changes nothing and answers in
   * `CommandResult.data`. An agent with a read-only grant is still offered it.
   */
  readOnly?: boolean;
  /**
   * What the headless form does and answers, for a caller with no dialog to
   * look at — an agent (ADR 0062). Left out, its title says enough.
   */
  agentDescription?: string;
  /**
   * An inline Command (CONTEXT.md "Command", ADR 0088) reads the palette's
   * whole query as its argument: asked on every change of the query, it offers
   * a row pinned above every other, or nothing when the query doesn't parse.
   * Only the Journal's date is one — the single exception to ADR 0091's marked
   * arguments; another needs its own decision. Pure
   * and quick — it runs on each keystroke. A Command may be inline only (no
   * `run` or `dialog`): it is then never listed by its title.
   */
  inline?: (query: string) => InlineOffer | undefined;
  /**
   * Not offered right now: the palette leaves it out, though Settings › Keys
   * still lists it to bind. A Window Command with no Window open (#663).
   */
  unavailable?: boolean;
}

/**
 * The compile-time manifest an App exports to join the shell (ADR 0003).
 * Everything the Core knows about an App goes through this object.
 */
export interface AppManifest {
  id: string;
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  /**
   * The one Module this App belongs to (ADR 0047, ADR 0057): its screens are
   * shown inside that Module's layout. Absent means the App has no destination
   * of its own — its screens still route, bare, and the palette reaches them.
   */
  module?: string;
  /** Accent color CSS value used for the App's items on shared surfaces. */
  color?: string;
  /** Built-in Document types this App owns (ADR 0019). Their `appId` is filled in by the registry. */
  types: DocumentTypeDef[];
  /** Roles this App lends to other types' Documents (ADR 0069). Their `appId` is filled in by the registry. */
  roles?: RoleDef[];
  /** Local-only tables ("_"-prefixed), never synced. */
  localTables?: CollectionDef[];
  screens: AppScreenDef[];
  cards: CardDef[];
  commands: CommandDef[];
  /**
   * Commands derived from live data (e.g. one "New <type>…" per user-defined
   * note type). A React hook — the palette calls it for every App in stable
   * registry order (ADR 0003), so it may use live queries.
   */
  useCommands?: () => CommandDef[];
  /**
   * ADR 0020: a Base board layout asks the App to change a guarded field
   * ("user wants engagement → IN_PROGRESS"). The App runs its real operation
   * and returns true, or declines with false. Absent = boards on this App's
   * guarded fields are read-only.
   */
  requestFieldChange?: (doc: Document, field: string, value: string) => Promise<boolean>;
  /** Contract implementations. */
  schedulable?: SchedulableProvider;
  timed?: TimedProvider;
  daylog?: DaylogProvider;
  /** Loggable (ADR 0031): this App's entities other Apps may log occurrences into. */
  loggable?: LoggableProvider;
  /** Tallying (ADR 0059): this App's types whose Documents may carry Tallies, and what an occurrence of each reports. */
  tallying?: TallyingDef[];
  /** Intake (ADR 0050): the ways this App accepts a Handoff from another App — each a dialog opened prefilled. */
  intakes?: IntakeDef[];
  /** Recallable (ADR 0073): this App's types whose Documents yield Prompts for the Knowledge App to practise. */
  recallable?: RecallableDef[];
  /**
   * Recallable, the practising side (ADR 0073): a Recallable Document — any
   * App's — is being deleted; take down what this App keeps about practising
   * it (the Knowledge App's Recalls). Run by Core from every place a Document
   * can be deleted, after the type's own cascade.
   */
  forgetRecallable?: (doc: Document) => Promise<void>;
  /**
   * A React hook the shell runs once, always, for this App — live work that
   * belongs to no screen (ADR 0032: creating Verses from unresolved names).
   * Must be cheap; runs whether or not any of the App's pages is open.
   */
  useBackground?: () => void;
  /** Panels on every open Document's side (see DocumentPanelDef). */
  documentPanels?: DocumentPanelDef[];
  /** A frame this App provides (ADR 0012). */
  frame?: FrameDef;
}
