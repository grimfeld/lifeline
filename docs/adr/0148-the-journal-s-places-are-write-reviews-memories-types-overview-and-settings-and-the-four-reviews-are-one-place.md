---
status: accepted
formerly: 0146
amends: ADR 0068 (in part — the Journal's places), ADR 0145 (in part — a review's page takes the margin too)
---

# The Journal's places are Write, Reviews, Memories, Types, Overview and Settings, and the four reviews are one place

ADR 0068 gave the Journal Days, their Weeks, Months, Quarters and Years, the user's own Types and every type's Templates. Its list of places grew one entry per thing: Today, This week, This month, This quarter, This year, Memories, Types and Templates. Four of the eight were the same place for four stretches, a past review had no place to be found from, and Types and Templates were two places for one subject.

The Journal's places are, in this order:

- **Write**: today's Day (what was "Today"). Its address stays `/app/journal`.
- **Reviews** (`/app/journal/p`): this week, month, quarter and year, each with the days left and its opening words, then a **shelf** of the past ones by Weeks, Months, Quarters or Years, newest first, written or not. A past review not written says how many Days it could draw on; opening it offers Start the review and writes nothing until that is pressed.
- **Memories**: as before.
- **Types**: the user's own Types, with **Templates** as its second tab. Templates is where each type's default Template is chosen: the default is the Template titled by the type's id, so choosing another swaps the two titles, and the old default keeps its body under a name of its own.
- **Overview** and **Settings**: arriving with part 2 of Journal 3.

The four reviews are **one place** because they are one act at four zooms: looking back over a stretch. A stretch is chosen inside Reviews, never in the list of places, so the list stays short on a phone's Phone dock and a past stretch is found where the current ones are.

Every old address still opens what it opened: `/app/journal/p/week` (and month, quarter, year) the current review, `/app/journal/p/<key>` that review, `/app/journal/templates` the Templates tab, and the old Collections addresses their Types. An address for a review that can't exist (`2026-W60`) says so and leads to Reviews.

A review's page keeps all it shows: its text from its Template, the finer stretches with their written dots, its Days with their opening words and what happened, previous, next, this one and up one. Its Reports, links, calendar and On this day sit in its **margin**, as a Day's do (ADR 0145), so on a phone they are one Sheet away; Reports still count mentioned, seen and visited apart. This settles what ADR 0145 left "until the Journal's period views are reworked".

## Considered options

- **Keep a place per stretch** — rejected: four entries for one act, and still nowhere for a past review.
- **Reviews as a Module page rather than an App screen** — rejected: the reviews and their Documents are the Journal App's, and its other screens already live under `/app/journal`.
- **Templates as a place of its own** — rejected: a Template belongs to a type, so it is found beside the types, and choosing a default needs both in view.
- **A default Template stored as a setting on the type** — rejected: the default is already the Template titled by the type's id, which a new Document of that type reads; a second record of it could disagree with the first.

## Consequences

- The list of places draws its current row and its labels with the sidebar's own tokens (`--sidebar-accent`, `--sidebar-accent-foreground`, and `--sidebar-muted-foreground`, equal to `--muted-foreground`), so a Module's theme can restyle it.
- Choosing a default Template writes two Templates; both writes happen or neither does.
