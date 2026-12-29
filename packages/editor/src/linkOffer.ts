import { isLinkable, singularOf, type DocumentTypeDef } from "@lifeline/core";

/** The type a link with no page has always made, offered first and chosen by Enter. */
export const THOUGHT_TYPE = "thought";

/** An Intake as the offer needs it: the registry's, with `links` set when what it makes is what the words name (a Person). */
export interface OfferIntake {
  key: string;
  title: string;
  links?: boolean;
}

export type LinkOfferEntry<I extends OfferIntake = OfferIntake> =
  /** Core's quick make, titled by the link's words: a Thought, or a type of the user's own. */
  | { kind: "make"; key: string; title: string; typeId: string }
  /** The App's own Intake dialog, handed the link's words (a Person): its rules hold, and nothing is made until it saves. */
  | { kind: "intake"; key: string; title: string; intake: I }
  /** The owning App makes it from the name by its own rules (`DocumentTypeDef.createNamed`, a Place). */
  | { kind: "named"; key: string; title: string; typeId: string };

/**
 * What opening a link with no page offers to make of it (#907): a Thought
 * first, then each Intake that makes what the words name (Contacts' Person),
 * each built-in type whose App makes one from a name alone (Atlas's Place),
 * and the user's own types. Only what the link would then lead to: a type
 * whose Documents no link resolves to is left out. Pure; the host draws it.
 */
export function linkOffer<I extends OfferIntake>({ types, intakes }: { types: readonly DocumentTypeDef[]; intakes: readonly I[] }): LinkOfferEntry<I>[] {
  const out: LinkOfferEntry<I>[] = [];
  const thought = types.find((t) => t.id === THOUGHT_TYPE);
  if (thought) out.push({ kind: "make", key: `make:${thought.id}`, title: singularOf(thought), typeId: thought.id });
  for (const i of intakes) if (i.links) out.push({ kind: "intake", key: `intake:${i.key}`, title: i.title, intake: i });
  for (const t of types) if (t.builtIn && t.createNamed && isLinkable(t)) out.push({ kind: "named", key: `named:${t.id}`, title: singularOf(t), typeId: t.id });
  for (const t of types) if (!t.builtIn && isLinkable(t)) out.push({ kind: "make", key: `make:${t.id}`, title: singularOf(t), typeId: t.id });
  return out;
}

// --- The request: one link's words at a time, asked for wherever a link is followed ---

let asked: string | null = null;
let last = "";
const listeners = new Set<() => void>();

/** Offer what to make of a link with no page (#907), or close the offer with null; `LinkOfferHost` draws it. */
export function offerLink(name: string | null): void {
  asked = name;
  if (name !== null) last = name;
  for (const l of listeners) l();
}

/** The words of the link the offer is open on, or null. */
export const askedLink = (): string | null => asked;

/** The words of the link the offer was last open on: its title while it fades out. */
export const lastAskedLink = (): string => last;

export function subscribeLinkOffer(l: () => void): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}
