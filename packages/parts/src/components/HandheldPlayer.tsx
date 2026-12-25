import { CoverArt, type StageEntry } from "./Stage";

/**
 * The handheld Player (CONTEXT.md, ADR 0140) for games: a console in the hand
 * with the cover on its screen (its titled tile when there is none or it fails
 * to load), a d-pad and two keys. A game has no Parts and the app keeps no
 * hours played, so nothing on it is a control: the whole drawing is for the
 * eye, hidden from screen readers. Upright in a narrow container (the screen
 * above the keys), held sideways at the desk.
 */
export function HandheldPlayer({ work }: { work: StageEntry }) {
  return (
    <div data-player="handheld" aria-hidden="true" className="bg-handheld flex w-64 max-w-full flex-wrap items-center justify-between gap-3 rounded-3xl p-4 shadow-lg cq-md:w-96 cq-md:flex-nowrap">
      {/* The d-pad. */}
      <div className="relative size-10 shrink-0 cq-md:size-12">
        <div className="bg-handheld-bezel absolute inset-x-0 top-1/3 h-1/3 rounded-sm" />
        <div className="bg-handheld-bezel absolute inset-y-0 left-1/3 w-1/3 rounded-sm" />
      </div>
      <div className="bg-handheld-bezel order-first flex aspect-4/3 basis-full items-center justify-center overflow-hidden rounded-md p-2 cq-md:order-none cq-md:min-w-0 cq-md:flex-1 cq-md:basis-auto">
        <CoverArt work={work} size="screen" />
      </div>
      {/* The two keys. */}
      <div className="relative size-10 shrink-0 cq-md:size-12">
        <div className="bg-handheld-key absolute top-0 right-0 size-1/2 rounded-full" />
        <div className="bg-handheld-key absolute bottom-0 left-0 size-1/2 rounded-full" />
      </div>
    </div>
  );
}
