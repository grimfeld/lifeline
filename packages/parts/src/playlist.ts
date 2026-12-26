/** What a playlist says of itself: its number of works, and whether it is ranked. */
export function playlistSummary(count: number, ranked: boolean): string {
  return `${count} ${count === 1 ? "work" : "works"}${ranked ? " · ranked" : ""}`;
}
