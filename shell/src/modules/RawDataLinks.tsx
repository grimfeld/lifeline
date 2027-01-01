import type { ComponentType } from "react";
import { NavLink } from "react-router";
import { cn } from "@lifeline/ui";
import { appById, appsOfModule, basePath, useDocumentTypes } from "@lifeline/core";
import { Table2 } from "lucide-react";

/**
 * A Module's link down to the raw layer: the Bases of the types its Apps own.
 * A Module links to its Bases but never re-hosts them (ADR 0057).
 */
export function RawDataLinks({ moduleId }: { moduleId: string }) {
  const links = useRawData(moduleId);
  if (links.length === 0) return null;
  return (
    <div className="flex flex-col gap-0.5">
      <div className="text-sidebar-muted-foreground px-2 py-1 text-xs font-medium">Raw data</div>
      {links.map(({ id, href, label, icon: Icon }) => (
        <NavLink key={id} to={href} className={navRowClass}>
          <Icon className="size-4 shrink-0" /> <span className="min-w-0 truncate">{label}</span>
        </NavLink>
      ))}
    </div>
  );
}

/** One raw data link: a type's Base, under the name and icon it goes by. */
export interface RawDataLink {
  id: string;
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

/**
 * A Module's raw data links, worked out live: the Bases of the types its Apps
 * own, for a Module that draws them itself (Money's Settings) rather than
 * under its places.
 */
export function useRawData(moduleId: string): RawDataLink[] {
  const appIds = new Set(appsOfModule(moduleId).map((a) => a.id));
  const types = useDocumentTypes().filter((t) => !t.internal && t.appId && appIds.has(t.appId));
  // Two Apps may name a type alike (Cinema's and the Discotheque's Playlists): those say whose they are.
  const shared = new Set(types.map((t) => t.label).filter((l, i, all) => all.indexOf(l) !== i));
  return types.map((t) => ({
    id: t.id,
    href: basePath(t.id),
    label: shared.has(t.label) ? `${t.label} · ${appById(t.appId!)?.title ?? t.appId}` : t.label,
    icon: t.icon ?? Table2,
  }));
}

/** A row of a Module's sidebar (its places, its raw data), in the sidebar's own tokens so a theme can restyle the list (ADR 0148). */
export function navRowClass({ isActive }: { isActive: boolean }) {
  return cn(
    "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
    isActive ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "hover:bg-sidebar-accent/(--places-hover)",
  );
}
