import type { ComponentType, ReactNode } from "react";
import { NavLink } from "react-router";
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
}

/**
 * The common shape of a hand-written Module (ADR 0057): a sidebar of its own
 * places then its raw data on the desk, the same places as tabs in the phone
 * dock above the Phone bar, and its own pages. What makes each Module its own is the list
 * of places, their names, and the pages — above all its home.
 */
export function handModule(opts: {
  id: string;
  title: string;
  places: ModulePlace[];
  pages: ModuleShell["pages"];
}): ModuleShell {
  const resolved = () =>
    opts.places.flatMap((p) => {
      const href =
        p.href ?? (p.page !== undefined ? (p.page ? `/module/${opts.id}/${p.page}` : `/module/${opts.id}`) : routeOfScreen(p.screen));
      return href ? [{ ...p, href }] : [];
    });

  function Nav() {
    return (
      <nav className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2">
        <div className="px-2 pt-1 text-base font-semibold tracking-tight">{opts.title}</div>
        <div className="flex flex-col gap-0.5">
          {resolved().map((p) => (
            <NavLink key={p.key} to={p.href} end={!p.nested} className={navRowClass}>
              <p.icon className="size-4" /> {p.title}
            </NavLink>
          ))}
        </div>
        <RawDataLinks moduleId={opts.id} />
      </nav>
    );
  }

  function Tabs() {
    return (
      <PhoneDock slot="module">
        <div className="flex gap-1 overflow-x-auto px-2 py-1.5 cq-md:hidden">
          {resolved().map((p) => (
            <NavLink
              key={p.key}
              to={p.href}
              end={!p.nested}
              className={({ isActive }) =>
                cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs whitespace-nowrap",
                  isActive ? "bg-sidebar-accent text-sidebar-accent-foreground border-transparent font-medium" : "text-sidebar-muted-foreground",
                )
              }
            >
              <p.icon className="size-3.5" /> {p.title}
            </NavLink>
          ))}
        </div>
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
          <aside className="bg-sidebar text-sidebar-foreground flex w-56 shrink-0 flex-col border-r cq-max-md:hidden">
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

  return { Layout, pages: opts.pages, placeScreens: opts.places.flatMap((p) => (p.screen ? [p.screen] : [])) };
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
