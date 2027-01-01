import { useEffect, useRef, type ComponentType, type ReactNode } from "react";
import { Link, useLocation, useResolvedPath } from "react-router";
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

  function Nav() {
    return (
      <nav className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2">
        <div className="px-2 pt-1 text-base font-semibold tracking-tight">{opts.title}</div>
        <div className="flex flex-col gap-0.5">
          {resolved().map((p) => (
            <PlaceLink key={p.key} place={p} className={navRowClass}>
              <p.icon className="size-4" /> {p.title}
              {p.useCount && <PlaceCount use={p.useCount} className="text-sidebar-muted-foreground ml-auto text-xs" />}
            </PlaceLink>
          ))}
        </div>
        {opts.rawData !== false && <RawDataLinks moduleId={opts.id} />}
      </nav>
    );
  }

  function Tabs() {
    if (opts.phonePlaces) return <EqualTabs places={resolve(opts.phonePlaces)} />;
    return (
      <PhoneDock slot="module">
        <TabRow>
          {resolved().map((p) => (
            <PlaceLink key={p.key} place={p} className="flex min-h-11 shrink-0 items-center">
              {({ isActive }) => (
                <span
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs whitespace-nowrap",
                    isActive ? "bg-sidebar-accent text-sidebar-accent-foreground border-transparent font-medium" : "text-sidebar-muted-foreground",
                  )}
                >
                  <p.icon className="size-3.5" /> {p.title}
                  {p.useCount && <PlaceCount use={p.useCount} />}
                </span>
              )}
            </PlaceLink>
          ))}
        </TabRow>
      </PhoneDock>
    );
  }

  function Layout({ children, bare = false }: { children: ReactNode; bare?: boolean }) {
    // Focus mode (a Practice): no sidebar, no tabs; the page is hidden, not unmounted (it holds
    // the Practice), and what is in focus mode is drawn in the host, in the Module's whole room.
    const focused = useFocusMode();
    return (
      <>
        {!focused && (
          <aside className="bg-sidebar text-sidebar-foreground places-focus flex w-56 shrink-0 flex-col border-r cq-max-md:hidden">
            <Nav />
          </aside>
        )}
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

/**
 * A link to a place, marked as current (`aria-current="page"`) on its own path
 * (and the paths below it, when `nested`) and on every path it `standsFor`.
 */
function PlaceLink({
  place,
  className,
  children,
}: {
  place: Resolved;
  className: string | ((s: { isActive: boolean }) => string);
  children: ReactNode | ((s: { isActive: boolean }) => ReactNode);
}) {
  const { pathname } = useLocation();
  const to = useResolvedPath(place.href).pathname;
  const here = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  const isActive = here === to || (!!place.nested && here.startsWith(to.endsWith("/") ? to : `${to}/`)) || !!place.standsFor?.(here);
  return (
    <Link to={place.href} aria-current={isActive ? "page" : undefined} className={typeof className === "function" ? className({ isActive }) : className}>
      {typeof children === "function" ? children({ isActive }) : children}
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
 * A Module's phone places as one row of equal tabs that doesn't scroll, each
 * a thumb's 44 px high: its icon over its name, the name cut with an ellipsis
 * before the row ever overflows (ADR 0065).
 */
function EqualTabs({ places }: { places: Resolved[] }) {
  return (
    <PhoneDock slot="module">
      <div data-module-tabs className="bg-places-row places-focus flex gap-1 px-2 cq-md:hidden">
        {places.map((p) => (
          <PlaceLink
            key={p.key}
            place={p}
            className={({ isActive }) =>
              cn(
                "my-1 flex min-h-11 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-0.5 rounded-md px-1 text-xs",
                isActive ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "text-sidebar-muted-foreground",
              )
            }
          >
            <p.icon className="size-4" />
            <span className="flex max-w-full min-w-0 items-center gap-1">
              <span className="min-w-0 truncate">{p.title}</span>
              {p.useCount && <PlaceCount use={p.useCount} />}
            </span>
          </PlaceLink>
        ))}
      </div>
    </PhoneDock>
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
    const current = row.current?.querySelector("[aria-current=page]");
    if (!row.current || !current) return;
    const [r, c] = [row.current.getBoundingClientRect(), current.getBoundingClientRect()];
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
