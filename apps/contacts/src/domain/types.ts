import { EXCHANGE_TYPE, PERSON_TYPE, type Document } from "@lifeline/core";
import type { ExchangeKind } from "./exchanges";

/**
 * The Person (CONTEXT.md, ADR 0113): someone I know, or knew. The Contacts
 * App's built-in type, in the People Module — Linkable by name and aliases,
 * mentionable, with a body for what I know of them.
 *
 * Where a Person's structured parts are kept (decided with #408, built by the
 * tickets after it). Each is only ever part of its Person, so each lives on
 * the Person Document itself, under a key the Contacts App owns, guarded and
 * moved only through the App's own page and dialogs (ADR 0019):
 *
 * - `occasions`: `{ id, label, day: "MM-DD" | "YYYY-MM-DD", yearly }[]` — a
 *   day whose year may be unknown (#410).
 * - `addresses`: `Address[]` (below).
 * - `contactDetails`: `ContactDetail[]` (below).
 * - `excludedFromDrifting`: boolean (#413).
 * - `dismissedTies`: `{ otherId, kind }[]` — Suggested Ties dismissed for good,
 *   on both People of the pair (ADR 0130).
 *
 * Keeping Addresses and Contact details as two keys on the Person is what
 * lets the agent wall (ADR 0114) strip them from every answer in one place.
 *
 * The type id is `contacts_person`, not `person`: a user-defined type made
 * before Person was built in is most likely `person` (the Type editor slugs
 * "Person"), and a user record sharing a built-in's id becomes its override
 * (`merge` in Core's type registry). Its Documents would silently turn into
 * Contacts People; ADR 0113 keeps them untouched until the user moves them.
 *
 * A **Tie** is the exception: it is between two People, stored once and read
 * from either end, so it is a Document of its own — an internal `contacts_tie`
 * type holding both ids and a label for each end (#412).
 */

/** Where a new Person lands (a home, never a rule). */
export const PEOPLE_FOLDER = "People";

/**
 * A place a Person lives or can be found (CONTEXT.md "Address"). Only ever
 * part of its Person; never shown to or written by an agent (ADR 0114).
 */
export interface Address {
  id: string;
  /** The user's own label: "Home", "Work", "Holiday house". */
  label: string;
  /** The postal text, as typed. */
  text: string;
  /** Found for `text` when it is saved; absent when the lookup failed. Only a current Address with both is a Pin. */
  lat?: number;
  lon?: number;
  /** They moved: off the map, kept on their page as history. */
  former: boolean;
}

export type ContactKind = "phone" | "email" | "handle";

/**
 * A way to reach a Person (CONTEXT.md "Contact detail"), acted on by a click
 * that follows its kind. Never a Pin; never shown to or written by an agent
 * (ADR 0114).
 */
export interface ContactDetail {
  id: string;
  /** The user's own label: "Mobile", "Work", "Instagram". */
  label: string;
  kind: ContactKind;
  /** The number, the address or the handle, as typed. */
  value: string;
  /** It stopped working: kept as history, no longer offered as a way to reach them. */
  former: boolean;
}

/**
 * The agent wall (ADR 0114): the keys of a Person an agent never reads or
 * writes, current and former alike. Declared on the Person type
 * (`agentWalled`), which the MCP server honours for any type: it strips them
 * from every answer and refuses every write that names them. A part added to
 * Person later that is as private belongs here.
 */
export const AGENT_WALLED_KEYS = ["addresses", "contactDetails"] as const;

export interface Person extends Document {
  type: typeof PERSON_TYPE;
  /** Their own name ("Anne"); optional, never part of the title once made, and one of their names for links (ADR 0117). */
  givenName?: string;
  /** The name they share with their family ("Dupont"); optional, never grouping. */
  familyName?: string;
  /** Other names they go by: `[[Mum]]` lands on Anne Dupont. */
  aliases: string[];
  /** What they are to me, in my own words ("my aunt"); "" when not said. Not a Tie, not a Tag. */
  relationship: string;
  /** What I know of them: my own words. */
  body?: string;
  /** Named days in their life (App-owned, guarded). */
  occasions?: Occasion[];
  /** Absent until the first is added. */
  addresses?: Address[];
  contactDetails?: ContactDetail[];
  /** Left out of Drifting by choice (#420). Absent means in. */
  excludedFromDrifting?: boolean;
  /** Suggested Ties dismissed for good (ADR 0130), `{ otherId, kind }[]`: App-owned, guarded, hidden. */
  dismissedTies?: { otherId: string; kind: TieKind }[];
}

/**
 * An Occasion (CONTEXT.md): a named day in a Person's life, held on that Person
 * under `occasions`. `day` is "YYYY-MM-DD", or "MM-DD" when the year is not
 * known; a once Occasion always has its year.
 */
export interface Occasion {
  id: string;
  label: string;
  day: string;
  yearly: boolean;
}

/** The internal type of a Tie (#412): stored once, read from either Person. */
export const TIE = "contacts_tie";

/**
 * A **Tie** (CONTEXT.md): how two People stand to each other, stored once.
 * `labelA` is what `a` is to `b` ("mother"), `labelB` what `b` is to `a`
 * ("daughter"). Free words. It never involves the user.
 */
export interface Tie extends Document {
  type: typeof TIE;
  a: string;
  b: string;
  labelA: string;
  labelB: string;
  /** What the Tie means, read from `a` to `b` (ADR 0130); absent for free words. The words stay what is shown. */
  kind?: TieKind;
}

/** A Tie's meaning, read from end `a` to end `b`: `parent` is "a is b's parent". */
export type TieKind = "parent" | "child" | "sibling" | "partner" | "grandparent" | "grandchild" | "auntUncle" | "nieceNephew" | "cousin";

/** The type of a Household (ADR 0117): App-prefixed, as Person's is, so a user's own `household` type stays theirs. */
export const HOUSEHOLD = "contacts_household";

/** Where a new Household lands (a home, never a rule). */
export const HOUSEHOLDS_FOLDER = "People/Households";

/**
 * One Person's place in a Household (ADR 0117): chosen, never matched by a
 * Family name. `since` and `until` are "YYYY-MM-DD" days, absent meaning
 * always; someone who moves out gets an `until` and is never removed (#462).
 * A Person is a member of a Household at most once.
 */
export interface Membership {
  personId: string;
  since?: string;
  until?: string;
}

/**
 * A **Household** (CONTEXT.md): the People who live together, "the Smiths".
 * Linkable by its title and aliases, with a body. Its `members` are the
 * Contacts App's own (guarded, hidden): only the Household page, its Peek and
 * a Person's page change them. It holds no Person's data, so deleting it
 * touches no Person; deleting a Person drops their memberships.
 */
export interface Household extends Document {
  type: typeof HOUSEHOLD;
  aliases: string[];
  members: Membership[];
  body?: string;
}

/** The Exchange's type (ADR 0131): named in Core (`EXCHANGE_TYPE`), so the Talked family reads it without importing Contacts. */
export const EXCHANGE = EXCHANGE_TYPE;

/** Where a new Exchange lands (a home, never a rule). */
export const EXCHANGES_FOLDER = "People/Exchanges";

/**
 * An **Exchange** (CONTEXT.md, ADR 0131): a call, video call, message, letter or talk in person
 * with `with` (Person ids; none once all of them were deleted), on `date`
 * (today or before), with an optional body for what was said. Its title is
 * derived from its kind and its People's names, and stored.
 */
export interface Exchange extends Document {
  type: typeof EXCHANGE_TYPE;
  kind: ExchangeKind;
  date: string;
  with: string[];
  body?: string;
}
