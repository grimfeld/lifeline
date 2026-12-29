import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import {
  aliasWrite,
  allDocuments,
  allDocumentTypes,
  allIntakes,
  buildLinkIndex,
  documentTypeSync,
  getDocument,
  patchDocument,
  quickMake,
  useDocumentTypes,
  type Document,
} from "@lifeline/core";
import { cn, Command, CommandGroup, CommandItem, CommandList, CommandShortcut, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, toast, useCommandState, useNarrow } from "@lifeline/ui";
import { useOpenDocument } from "./openDocument";
import { askedLink, lastAskedLink, linkOffer, offerLink, subscribeLinkOffer, type LinkOfferEntry } from "./linkOffer";

type Intake = ReturnType<typeof allIntakes>[number];

/**
 * Once something is made of the link's words, the link leads to it: when the
 * App made it under another name (a Person typed over in its Intake), the
 * words become one of its aliases.
 */
async function leadHere(name: string, made: Document): Promise<void> {
  const index = buildLinkIndex(await allDocuments(), allDocumentTypes());
  const ref = index.resolve(name);
  if (ref.kind === "doc" && ref.id === made.id) return;
  const alias = aliasWrite(name, made, documentTypeSync(made.type));
  if (alias) await patchDocument(made.id, { [alias.key]: alias.value });
}

/**
 * The offer on a link with no page (#907): what to make of it, Thought first
 * and chosen by Enter, then a Person, a Place and the user's own types
 * (`linkOffer`). Nothing is made until one is picked. A Person is made through
 * its App's own Intake, as the Selection menu does, so its rules hold; a Place
 * by its App's `createNamed`; a Thought and the user's own types by Core's
 * quick make. The new page takes the link's words as its title, the link then
 * leads to it, and it opens the way a followed link does. Mounted once, by the shell.
 */
export function LinkOfferHost() {
  const name = useSyncExternalStore(subscribeLinkOffer, askedLink);
  const [handing, setHanding] = useState<{ intake: Intake; name: string } | null>(null);
  /** What had the focus when the offer opened: the link, or the text it was opened from. */
  const opener = useRef<Element | null>(null);
  const types = useDocumentTypes();
  const narrow = useNarrow();
  const openDoc = useOpenDocument();
  const entries = useMemo(() => linkOffer({ types, intakes: allIntakes() }), [types]);
  const list = useRef<HTMLDivElement>(null);

  // An Intake's form opened from the offer has no opener left to give the focus back to: once it has gone, the link takes it.
  useEffect(() => {
    if (handing) return;
    const back = window.setTimeout(() => {
      if (document.activeElement === document.body && opener.current instanceof HTMLElement) opener.current.focus({ preventScroll: true });
    });
    return () => window.clearTimeout(back);
  }, [handing]);

  /** Makes the link lead to what was made, and opens it: made it is, so it opens even when the link could not be pointed at it. */
  async function linkAndOpen(words: string, made: Document) {
    try {
      await leadHere(words, made);
      toast.success(`Created “${made.title}”`);
    } catch (err) {
      toast.error(`Created ${made.title}, but couldn’t link “${words}” to it — ${err instanceof Error ? err.message : String(err)}`);
    }
    openDoc(made);
  }

  async function choose(words: string, entry: LinkOfferEntry<Intake>) {
    offerLink(null);
    if (entry.kind === "intake") return setHanding({ intake: entry.intake, name: words });
    try {
      const make = entry.kind === "named" ? documentTypeSync(entry.typeId)?.createNamed : (title: string) => quickMake(entry.typeId, title);
      if (!make) throw new Error(`no App makes a ${entry.title}`);
      await linkAndOpen(words, await make(words));
    } catch (err) {
      toast.error(`Couldn’t create “${words}” — ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function saved(words: string, id: string) {
    const made = await getDocument(id);
    if (made) await linkAndOpen(words, made);
  }

  return (
    <>
      <Dialog open={name !== null} onOpenChange={(o) => !o && offerLink(null)}>
        <DialogContent
          // On a phone Close is the one way out by touch: 44px of it.
          className={cn("gap-3 p-0 sm:max-w-sm", narrow && "[&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:top-1 [&>[data-slot=dialog-close]]:right-1")}
          // The named list of choices takes the focus, not its first button: it says which choice is active,
          // Enter picks it (a Thought, first) and the arrows move between them. cmdk takes the list out of the
          // Tab order (its tabIndex -1 over ours): put back, Tab and Shift+Tab come round to it from Close.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            opener.current = document.activeElement;
            if (list.current) list.current.tabIndex = 0;
            list.current?.focus();
          }}
        >
          <DialogHeader className="min-w-0 px-4 pt-4 pr-12">
            {/* The words may be as long as a person can type: they wrap, never spill. */}
            <DialogTitle className="min-w-0 [overflow-wrap:anywhere]">Make “{name ?? lastAskedLink()}”</DialogTitle>
            <DialogDescription>{narrow ? "It has no page yet. Pick what it is." : "It has no page yet. Pick what it is: Enter makes a Thought."}</DialogDescription>
          </DialogHeader>
          {name !== null && (
            <Command className="bg-transparent pb-2">
              <NameActive list={list} />
              <CommandList ref={list} label="What to make" className="max-h-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/(--focus-share) focus-visible:ring-inset">
                <CommandGroup>
                  {entries.map((e, i) => (
                    <CommandItem key={e.key} value={e.key} onSelect={() => void choose(name, e)} className={cn("min-w-0", narrow && "min-h-11")}>
                      <EntryIcon entry={e} />
                      <span className="min-w-0 flex-1 truncate">{e.title}</span>
                      {i === 0 && !narrow && <CommandShortcut>↵</CommandShortcut>}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          )}
        </DialogContent>
      </Dialog>
      {handing && (
        <handing.intake.dialog
          open
          onOpenChange={(o) => !o && setHanding(null)}
          handoff={{ title: handing.name, text: handing.name }}
          onSaved={(id) => void saved(handing.name, id)}
        />
      )}
    </>
  );
}

/**
 * Names the active choice on the focused list (`aria-activedescendant`) from the moment it opens:
 * cmdk names it only once the choice moves, as it picks the first before that one draws itself picked.
 */
function NameActive({ list }: { list: RefObject<HTMLDivElement | null> }) {
  const value = useCommandState((s) => s.value);
  useLayoutEffect(() => {
    const active = list.current?.querySelector<HTMLElement>('[cmdk-item][aria-selected="true"]');
    if (active) list.current!.setAttribute("aria-activedescendant", active.id);
  }, [value, list]);
  return null;
}

/** The Intake's icon, or the type's own, as the Selection menu shows them. */
function EntryIcon({ entry }: { entry: LinkOfferEntry<Intake> }) {
  const Icon = entry.kind === "intake" ? entry.intake.icon : documentTypeSync(entry.typeId)?.icon;
  return Icon ? <Icon className="size-4 shrink-0" /> : null;
}
