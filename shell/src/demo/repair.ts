import {
  allWorkspaces,
  currentWorkspaceId,
  db,
  loadWindowLayout,
  moduleById,
  moduleHome,
  DESK_SURFACES,
  pathOnly,
  routeTarget,
  saveWindowLayout,
  SCREENS_TARGET,
  screensOfWorkspace,
} from "@lifeline/core";
import { FALLBACK_PLACE, lastPlace, rememberPlace } from "../nav/resume";

/** The id of a record, as `newId()` makes it: a whole segment of an address. */
const ID = /^[a-z0-9]{15}$/;

/** The records an address names in its path. */
export function idsIn(route: string): string[] {
  return pathOnly(route).split("/").filter((part) => ID.test(part));
}

/**
 * Where an address that names an erased record leads instead: a Screen's to
 * `screen` (the Workspace's first, Home), any other's to the front page of the
 * Module, Surface or page it was in.
 */
export function placeInstead(route: string, screen: string | undefined): string {
  const { kind, target } = routeTarget(pathOnly(route));
  if (target === SCREENS_TARGET && screen) return `/screen/${screen}`;
  if (kind === "page") return ["/vault", "/base"].find((home) => route.startsWith(`${home}/`)) ?? FALLBACK_PLACE;
  const module = moduleById(target);
  return module ? moduleHome(module) : (DESK_SURFACES.find((s) => s.id === target)?.path ?? FALLBACK_PLACE);
}

/** Whether the store never held this record, or was erased since: a deleted one still has its row. */
async function isErased(id: string): Promise<boolean> {
  // Around Core's gates on purpose: a Private Document while locked, or another Workspace's, is still there.
  const rows = await Promise.all(
    db()
      .tables.filter((t) => !t.name.startsWith("_"))
      .map((t) => t.get(id)),
  );
  return !rows.some(Boolean);
}

/**
 * Lead every place this browser remembers outside the store — the open Windows,
 * the last place, the address itself — to a record that exists. A reload while
 * the life is being written erases the store and seeds new records, and what
 * was open still names the old ones. Run before the app reads any of them, on
 * every open: a Demo left broken before this is repaired too. The addresses
 * behind this one in the tab's history can't be read, so Back may still reach an
 * erased record. Home is found there too, unless its life was seeded before #877.
 */
export async function repairPlaces(): Promise<void> {
  const workspaces = await allWorkspaces();
  /** `route` if everything it names is there, else where it leads instead in that Workspace. */
  const repaired = async (route: string, workspaceId: string) => {
    if (!(await Promise.all(idsIn(route).map(isErased))).some(Boolean)) return route;
    // An id that names no Workspace is in the first one (`currentWorkspace`).
    const workspace = workspaces.find((w) => w.id === workspaceId) ?? workspaces[0];
    return placeInstead(route, (await screensOfWorkspace(workspace?.id))[0]?.id);
  };

  for (const id of new Set([currentWorkspaceId(), ...workspaces.map((w) => w.id)])) {
    const last = lastPlace(id);
    const place = await repaired(last, id);
    if (place !== last) rememberPlace(id, place);

    const layout = loadWindowLayout(id);
    if (!layout) continue;
    const windows = await Promise.all(layout.windows.map(async (w) => ({ ...w, route: await repaired(w.route, id) })));
    if (windows.some((w, i) => w.route !== layout.windows[i]!.route)) saveWindowLayout(id, { ...layout, windows });
  }

  const address = location.pathname + location.search + location.hash;
  const here = await repaired(address, currentWorkspaceId());
  if (here !== address) history.replaceState(history.state, "", here);
}
