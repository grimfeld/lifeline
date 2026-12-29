---
status: accepted
amends: ADR 0023 (in part — what a click on a Ghost node does)
---

# A Ghost node, like a dotted link, offers what to make of it

ADR 0023 had a click on a Ghost node create the Note, exactly like clicking an unresolved
wikilink. Opening a dotted link (a wikilink with no page) no longer makes anything by itself
(#907): it offers what to make of the link's words, a Thought first and chosen by Enter, then
a Person, a Place and the person's own Linkable types, and nothing is made until one is picked.
A Ghost node is the same hole drawn on a Graph, and it opens through the same path
(`useOpenLinkRef` with an unresolved name), so it offers the same choices: the Graph, the
Local graph and the Graph card stay exactly like the link itself.

## Considered options

- Keep the Ghost node making a Note at once — rejected: a Note is no longer what a dotted link
  makes by default, and two answers to the same hole would surprise.

## Consequences

- A Ghost node's click makes nothing until a choice is picked; Escape or Close leaves the Graph as it was.
