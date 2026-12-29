/** A random element of `pool`, never `excludeId` when the pool has more than one entry. */
export function pickRandom<T extends { id: string }>(pool: T[], excludeId?: string, rnd: () => number = Math.random): T | undefined {
  if (pool.length === 0) return undefined;
  const candidates = pool.length > 1 && excludeId ? pool.filter((x) => x.id !== excludeId) : pool;
  return candidates[Math.floor(rnd() * candidates.length)];
}
