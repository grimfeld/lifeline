import { sameValue } from "./fieldDraft";

/**
 * Where the editor's save queue stands (`DocumentEditor`'s `pending` and
 * `flush`), as the Not saved yet line reads it. Pure: the editor reports each
 * write starting, landing or failing, and the connection coming and going.
 *
 * - **saving**: a write is on its way.
 * - **failed**: a write failed, and no write started since has landed. Its edit
 *   went back in the queue, so only a write that started after the failure
 *   carries it; one already on its way when it failed does not clear it.
 * - **offline**: every write landed, with no connection. The store is the
 *   device's own (writes go to IndexedDB and wait in its outbox to sync), so
 *   the page is saved: offline is never "not saved".
 * - **saved**: every write landed.
 */
export type SaveState = "saving" | "failed" | "saved" | "offline";

export interface SaveQueue {
  /** Writes on their way. */
  writing: number;
  /** The newest write started. */
  latest: number;
  /** The newest write started when the last failure came back, or null while nothing has failed since. */
  failedAt: number | null;
  online: boolean;
}

export type SaveEvent =
  | { type: "start"; id: number }
  | { type: "done"; id: number }
  | { type: "fail"; id: number }
  | { type: "online"; online: boolean };

export function initialSaveQueue(online = true): SaveQueue {
  return { writing: 0, latest: 0, failedAt: null, online };
}

export function saveQueue(q: SaveQueue, e: SaveEvent): SaveQueue {
  switch (e.type) {
    case "start":
      return { ...q, writing: q.writing + 1, latest: Math.max(q.latest, e.id) };
    case "done":
      return { ...q, writing: Math.max(0, q.writing - 1), failedAt: q.failedAt !== null && e.id > q.failedAt ? null : q.failedAt };
    case "fail":
      return { ...q, writing: Math.max(0, q.writing - 1), failedAt: q.latest };
    case "online":
      return { ...q, online: e.online };
  }
}

export function saveState(q: SaveQueue): SaveState {
  if (q.failedAt !== null) return "failed";
  if (q.writing > 0) return "saving";
  return q.online ? "saved" : "offline";
}

/** Whether the page isn't saved, and the line says so. */
export function notSaved(q: SaveQueue): boolean {
  return saveState(q) === "failed";
}

/**
 * What a failed write puts back in the queue: the fields it carried, less those a later
 * write has carried since (`carried`: each field's newest write). That one is newer, so
 * trying this one again would write older text over it.
 */
export function toRetry<T extends object>(patch: T, id: number, carried: Readonly<Record<string, number>>): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([key]) => (carried[key] ?? id) <= id)) as Partial<T>;
}

/**
 * How long a failing save waits before it is tried again by itself, after `failures` in a
 * row: 3 seconds, then twice as long each time, up to a minute. A save that can never land
 * settles there: one try a minute, at the device's own store and never the server.
 */
export function retryDelay(failures: number): number {
  return Math.min(60_000, 3000 * 2 ** (failures - 1));
}

/**
 * For each field written that the store hasn't shown yet: the value it showed then, and each
 * one written since, newest last. The store lags behind a write (`bodyEcho`), so the next one
 * builds on the newest of these rather than put back an older value.
 */
export type Trails = Readonly<Record<string, readonly unknown[]>>;

const mapTrails = (trails: Trails, next: (trail: readonly unknown[], key: string) => readonly unknown[]): Trails =>
  // A trail of one value has nothing written left in it.
  Object.fromEntries(Object.entries(trails).map(([key, trail]) => [key, next(trail, key)] as const).filter(([, trail]) => trail.length > 1));

/** `trails` once `patch` is written over a Document the store shows as `doc`. */
export function extended(trails: Trails, doc: Record<string, unknown>, patch: Record<string, unknown>): Trails {
  return { ...trails, ...Object.fromEntries(Object.entries(patch).map(([key, value]) => [key, [...(trails[key] ?? [doc[key]]), value]])) };
}

/** `trails` now the store shows `doc`: a value of ours is it catching up; any other is a change made elsewhere, and wins. */
export function caughtUp(trails: Trails, doc: Record<string, unknown>): Trails {
  return mapTrails(trails, (trail, key) => {
    // The last that matches: one written, changed and written back is the newest, landed.
    const at = trail.map((value) => sameValue(value, doc[key])).lastIndexOf(true);
    return at < 0 ? [] : trail.slice(at);
  });
}

/** `trails` without the write that carried `patch`, the last one: it failed. */
export function takenBack(trails: Trails, patch: object): Trails {
  return mapTrails(trails, (trail, key) => (key in patch ? trail.slice(0, -1) : trail));
}

/** The newest value written of each field. */
export function newest(trails: Trails): Record<string, unknown> {
  return Object.fromEntries(Object.entries(trails).map(([key, trail]) => [key, trail.at(-1)]));
}
