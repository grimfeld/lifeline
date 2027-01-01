---
status: accepted
amends: ADR 0066 (in part — Money no longer lands on its Overview)
---

# Money's acts come before its Overview, it opens on Spend, and a phone shows four places with the rest under Look up

ADR 0066 made a Module's Overview its landing page: the page of Cards it opens on. Money opens on it, and what Money is used for most (recording a Spend, filing an uncategorized Transaction, setting a Target) is a few steps in from there. Its places are a flat list led by Overview, and on a phone they are a scrolling row of pills in the Phone dock.

## Decision

Money puts the three places you **act** in ahead of the places you **read**, and opens on the first of them.

- **On the desk**, Money's places are Spend, Categorize and Targets, then Overview, Pocket, Transactions, Reports, Prices and Settings. **Targets** is what was the Budget place, at the same address and with the same Commands; "Budget" stays the word for the whole month.
- **Money opens on Spend.** Overview keeps its Cards and its arrangements (ADR 0066) at an address of its own, `/module/money/overview`; it is no longer the page Money lands on. Every address that works today still opens what it opened.
- **On a phone**, Money's places are one row of four equal tabs that doesn't scroll: Spend, Categorize, Targets and **Look up**. Look up is a page listing every other place, each with one figure, with net worth and Budget used at the top; it is marked as current on every place reached from it. Core's Phone bar stays under the row (ADR 0053, 0133).
- **Settings** is a page of Money's own, and Money's raw data links move there from the list of places.

The shared Module shell lets a Module give a set of phone places apart from the desk's, and a count beside a place. A Module that gives neither looks as before.

Money gets there in parts: the places, Look up and Settings first, while Money still opens on Overview; then Spend, which Money opens on; then Categorize and Targets.

## Considered options

- **Keep Overview first and add the acts after it** — rejected: the acts are what Money is opened for, and a page of Cards in front of them is a step on every visit.
- **Every place as a tab on a phone** — rejected: nine places don't fit one row of targets 44 px wide, and a scrolling row hides the ones past the edge.
- **The four places in place of the Phone bar**, as the prototype drew them — rejected: the Phone bar is Core's, the same in every Module (ADR 0053, 0133).

## Consequences

- ADR 0066 still holds for Money's Overview (a default the user rearranges), except that it is not Money's landing page. Other Modules still land on their Overview.
- Overview is described in `CONTEXT.md` as a Module's page of Cards, which it may or may not land on.
