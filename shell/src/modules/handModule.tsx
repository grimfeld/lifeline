import { useEffect, useRef, type ComponentType, type ReactNode } from "react";
import { Link, resolvePath, useLocation } from "react-router";
import { cn, FocusModeHost, PageHeader, PhoneDock, useFocusMode } from "@lifeline/ui";
import { screenRoute, screensOf } from "@lifeline/core";
import { navRowClass, RawDataLinks } from "./RawDataLinks";
import type { ModuleShell } from "./shells";

type Icon = ComponentType<{ className?: string }>;

/** One entry in a hand-written Module's navigation: its own page, or one of its Apps' screens under a name the Module chooses. */
export interface ModulePlace {
  key: string;
  title: string;
  icon: Icon;
  /** The Module's own page, relative to `/module/<id>` ("" is its home). */
  page?: string;
  /** Or: the id of the App screen that is this place. */
  screen?: string;
  /** Or: a route of its own — an App screen with its parameter filled in ("this week"). */
  href?: string;
  /** Also the place for the paths below its own (the Topics, on a Topic's page); else only its exact path. */
  nested?: boolean;
  /**
   * Also the place for these other paths: it is marked as current on each
   * pathname this says yes to, besides its own (a phone's Look up, current on
   * every place reached from it). Build one with `pathsUnder`.
   */
  standsFor?: (pathname: string) => boolean;
  /**
   * A count shown beside its name, worked out live: a hook, called while the
   * place is drawn. `undefined` shows nothing; any number, 0 included, shows.
   */
  useCount?: () => number | undefined;
}

/** A place's resolved form: its route filled in. */
type Resolved = ModulePlace & { href: string };

/**
 * The common shape of a hand-written Module (ADR 0057): a sidebar of its own
 * places then its raw data on the desk, the same places as tabs in the phone
 * dock above the Phone bar, and its own pages. What makes each Module its own is the list
 * of places, their names, and the pages — above all its home.
 */
export function handModule(opts: {
  id: string;
  title: string;
  /** Its places on the desk, in the sidebar; on a phone too, unless `phonePlaces` says otherwise. */
  places: ModulePlace[];
  /**
   * Its places on a phone, apart from the desk's: then the Phone dock holds
   * one row of equal tabs that doesn't scroll, so keep it to four or so.
   * Unset, the phone shows `places` as a scrolling row of pills.
   */
  phonePlaces?: ModulePlace[];
  /** Its raw data links under its places on the desk (default); `false` leaves them out, for a Module that shows them elsewhere (its Settings). */
  rawData?: boolean;
  pages: ModuleShell["pages"];
}): ModuleShell {
  const resolve = (places: ModulePlace[]): Resolved[] =>
    places.flatMap((p) => {
      const href =
        p.href ?? (p.page !== undefined ? (p.page ? `/module/${opts.id}/${p.page}` : `/module/${opts.id}`) : routeOfScreen(p.screen));
      return href ? [{ ...p, href }] : [];
    });
  const resolved = () => resolve(opts.places);

  function Tabs() {
    const items = usePlaceItems(opts.phonePlaces ? resolve(opts.phonePlaces) : resolved());
    return (
      <PhoneDock slot="module">
        {opts.phonePlaces ? (
          <div data-module-tabs className="bg-places-row places-focus flex gap-1 px-2 cq-md:hidden">
            {items.map((item) => (
              <EqualTabLink key={item.key} item={item} />
            ))}
          </div>
        ) : (
          <TabRow>
            {items.map((item) => (
              <PillPlaceLink key={item.key} item={item} />
            ))}
          </TabRow>
        )}
      </PhoneDock>
    );
  }

  function Sidebar() {
    const items = usePlaceItems(resolved());
    return <PlacesSidebar title={opts.title} items={items}>{opts.rawData !== false && <RawDataLinks moduleId={opts.id} />}</PlacesSidebar>;
  }

  function Layout({ children, bare = false }: { children: ReactNode; bare?: boolean }) {
    // Focus mode (a Practice): no sidebar, no tabs; the page is hidden, not unmounted (it holds
    // the Practice), and what is in focus mode is drawn in the host, in the Module's whole room.
    const focused = useFocusMode();
    return (
      <>
        {!focused && <Sidebar />}
        <div className="flex min-w-0 flex-1 flex-col">
          {!focused && <Tabs />}
          <main className={cn("min-w-0 flex-1", bare ? "overflow-hidden" : "overflow-y-auto")} hidden={focused}>
            {children}
          </main>
          <FocusModeHost />
        </div>
      </>
    );
  }

  const screens = [...opts.places, ...(opts.phonePlaces ?? [])].flatMap((p) => (p.screen ? [p.screen] : []));
  return { Layout, pages: opts.pages, placeScreens: [...new Set(screens)] };
}

/**
 * A `standsFor` that says yes to each of these paths and to every path below
 * it: `pathsUnder("/module/money/overview", "/app/ledger")`. A path ending in
 * `$` is that path alone (`"/module/money$"`, not its pages).
 */
export function pathsUnder(...paths: string[]): (pathname: string) => boolean {
  return (pathname) =>
    paths.some((p) => (p.endsWith("$") ? pathname === p.slice(0, -1) : pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`)));
}

/** A place as drawn: where it goes, its name and icon, and whether it is the current one. */
export interface PlaceItem {
  key: string;
  href: string;
  title: string;
  icon: Icon;
  current: boolean;
  /** As `ModulePlace.useCount`: a count beside its name, worked out live. */
  useCount?: () => number | undefined;
}

/**
 * The Module's resolved places as drawn, each current (`aria-current="page"`)
 * on its own path (and the paths below it, when `nested`) and on every path it
 * `standsFor`.
 */
function usePlaceItems(places: Resolved[]): PlaceItem[] {
  const { pathname } = useLocation();
  const here = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return places.map((p) => {
    const to = resolvePath(p.href).pathname;
    const current = here === to || (!!p.nested && here.startsWith(to.endsWith("/") ? to : `${to}/`)) || !!p.standsFor?.(here);
    return { key: p.key, href: p.href, title: p.title, icon: p.icon, current, useCount: p.useCount };
  });
}

/**
 * A desk Window's places down its left (ADR 0057): the Module's (or the
 * Calendar's, ADR 0152) title, then its places; `children` go below them (a
 * Module's raw data, the Calendar's Settings at the foot). Hidden in a narrow
 * Window, where a `TabRow` holds the places instead.
 */
export function PlacesSidebar({ title, label, items, children }: { title: string; label?: string; items: PlaceItem[]; children?: ReactNode }) {
  return (
    <aside className="bg-sidebar text-sidebar-foreground places-focus flex w-56 shrink-0 flex-col border-r cq-max-md:hidden">
      <nav aria-label={label} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2">
        <div className="px-2 pt-1 text-base font-semibold tracking-tight">{title}</div>
        <SidebarPlaces items={items} />
        {children}
      </nav>
    </aside>
  );
}

/** A list of places in the sidebar, one row each. */
export function SidebarPlaces({ items, className }: { items: PlaceItem[]; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      {items.map((item) => (
        <Link key={item.key} to={item.href} aria-current={item.current ? "page" : undefined} className={navRowClass({ isActive: item.current })}>
          <item.icon className="size-4 shrink-0" /> {item.title}
          {item.useCount && <PlaceCount use={item.useCount} className="text-sidebar-muted-foreground in-aria-[current=page]:text-(--sidebar-accent-muted-foreground) ml-auto text-xs" />}
        </Link>
      ))}
    </div>
  );
}

/** A place in a `TabRow`: a pill in a thumb's 44 px. */
export function PillPlaceLink({ item }: { item: PlaceItem }) {
  return (
    <Link to={item.href} aria-current={item.current ? "page" : undefined} className="flex min-h-11 shrink-0 items-center">
      <span
        className={cn(
          "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs whitespace-nowrap",
          item.current ? "bg-sidebar-accent text-sidebar-accent-foreground border-transparent font-medium" : "text-sidebar-muted-foreground",
        )}
      >
        <item.icon className="size-3.5" /> {item.title}
        {item.useCount && <PlaceCount use={item.useCount} />}
      </span>
    </Link>
  );
}

/**
 * A place in one row of equal tabs that doesn't scroll, a thumb's 44 px high:
 * its icon over its name, the name cut with an ellipsis before the row ever
 * overflows (ADR 0065). `small` is for a row of seven (the Calendar's, ADR
 * 0152): the reference's 10 px and no side padding, so "Upcoming" is whole.
 */
export function EqualTabLink({ item, small = false }: { item: PlaceItem; small?: boolean }) {
  return (
    <Link
      to={item.href}
      aria-current={item.current ? "page" : undefined}
      className={cn(
        "my-1 flex min-h-11 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-0.5 rounded-md",
        small ? "text-2xs" : "px-1 text-xs",
        item.current ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "text-sidebar-muted-foreground",
      )}
    >
      <item.icon className="size-4" />
      <span className="flex max-w-full min-w-0 items-center gap-1">
        <span className="min-w-0 truncate">{item.title}</span>
        {item.useCount && <PlaceCount use={item.useCount} />}
      </span>
    </Link>
  );
}

/** A place's live count, beside its name; nothing while it has none. Its own component, so the Module's hook runs by the rules of hooks. */
function PlaceCount({ use, className }: { use: () => number | undefined; className?: string }) {
  const n = use();
  if (n === undefined) return null;
  // The space keeps it a word of its own in the link's name ("Categorize 12"); flex layout drops it.
  return (
    <>
      {" "}
      <span className={cn("shrink-0 tabular-nums", className)}>{n}</span>
    </>
  );
}

/**
 * The places as a row of tabs, each a thumb's 44 px high around its pill. A
 * row wider than its container scrolls sideways, and to the current place, so
 * the last ones are never current out of sight. It scrolls again when the path
 * changes, or `current` does (the Calendar's views differ only by `?view=`).
 */
export function TabRow({ current, children }: { current?: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => {
    const active = row.current?.querySelector("[aria-current=page]");
    if (!row.current || !active) return;
    const [r, c] = [row.current.getBoundingClientRect(), active.getBoundingClientRect()];
    // The row alone moves (scrollIntoView could move the page with it).
    row.current.scrollLeft += c.left + c.width / 2 - (r.left + r.width / 2);
  }, [pathname, current]);
  return (
    <div ref={row} data-module-tabs className="bg-places-row places-focus flex gap-1 overflow-x-auto px-2 cq-md:hidden">
      {children}
    </div>
  );
}

/** An App screen's route; undefined when that App is not registered, so its place is skipped. */
function routeOfScreen(id: string | undefined): string | undefined {
  const s = id ? screensOf().find((x) => x.id === id) : undefined;
  return s && screenRoute(s);
}

/** The heading every Module home opens with. */
export function ModuleHomeHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <PageHeader title={title} className="w-auto" />
      {subtitle && <span className="text-muted-foreground text-sm first-letter:uppercase">{subtitle}</span>}
    </div>
  );
}
