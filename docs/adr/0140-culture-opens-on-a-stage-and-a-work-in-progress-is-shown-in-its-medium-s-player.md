---
status: accepted
amends: ADR 0066 (in part — Culture's Overview has a fixed stage above its Cards), ADR 0110 (in part — a Work page shows a player in place of the cover while the work is in progress)
---

# Culture opens on a stage, and a work in progress is shown in its medium's player

Culture's Overview drew everything in progress as the same small Card, whatever its medium, and the everyday act, the next Part, was its smallest control.

So Now opens on a **stage**: one work in progress in its medium's **player**, with the next act as its main button and a strip to switch between works. The Overview's Cards follow below it and stay the user's to arrange. The same player replaces the cover on a Work page while the work is in progress, and only then.

A player owns no rule and stores nothing. It draws the run the Parts kit derives (ADR 0074) and calls the owning App's transitions.

## Considered options

- **One player for every medium.** Rejected: a film, an album and a game would again be handled like a book.
- **The stage as a Card.** Rejected: it needs the page's width and the Phone dock's main button, and a Card can be removed, which would leave Now without its point.
- **A player for every work, whatever its shelf.** Rejected: what is in progress would no longer stand out.
- **Colours taken from the cover.** Rejected: covers come from other sites, whose pixels a page often can't read.

## Consequences

- An Overview may have a fixed part above its Cards. Only Culture's does.
- Culture's default Cards are what is waiting (Nightstand, To watch, To listen, To play), no longer what is in progress.
- On a phone the next act sits in the Phone dock, on Now and on a Work page in progress. A Work page's header stays at the top (ADR 0064).
- A new medium needs a player, or falls back to its plain cover.
