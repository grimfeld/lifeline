---
status: accepted
amends: ADR 0068 (in part — the Journal's Day page becomes one of four distances it is read at, all keeping the open Day)
---

# The Journal is read at four distances that keep the open Day

ADR 0068 gave the Journal a writing interface of its own built around one Day at a time. To look back, a person paged day by day, or used the small calendar in the margin, which says only which days were written. Nothing let them read a week or a month through, or see a year of writing at once.

The Journal is read at four **distances**: **Page** (one Day, as today), **Days** (the Days one under the other, newest first), **Month** and **Year**. One row of tabs above the page moves between them.

- **They keep the open Day.** Moving between distances never changes which Day is open: zooming out shows where it sits, zooming back in returns to it. Today returns to today at the distance you are at.
- **The distance is in the address,** as `z=days|month|year` beside `d=` on `/app/journal`, so a distance can be linked, survives a reload, and Back returns to the previous one. Page has no `z`. An address with a date alone, or with a distance it does not know, opens Page: every existing Journal address and Command opens what it did before, and no new App screen is needed.
- **One editor is open at a time.** At the wider distances a Day opens for reading; writing happens at Page.
- **Days folds what wasn't written.** Each run of unwritten days folds into one line that opens, and each week leads to its review. Written means what it means elsewhere: a Day holding only its Template is not written.
- **The keys follow the distance.** Alt+←/→ steps the open Day by one step of the distance and Alt+Shift+←/→ to the nearest written Day; neither fires while you write.

Month and Year arrive with their own parts; until then their addresses open Page.

## Considered options

- **A screen of its own per distance (`/app/journal/days`)** — rejected: each Command and link that opens a Day would need to know which screen it lands on, and moving between screens would lose the open Day unless every screen carried it anyway.
- **Writing at every distance** — rejected: several editors open at once over the same store, and a scroll that moves the caret, for no gain over opening the Day at Page.
- **Days as a filtered list of all Days, without folding** — rejected: years of quiet weeks would bury the written ones, and a list of only written Days hides that time passed.

## Consequences

- Looking back reads like a book, a week at a glance, without paging day by day.
- The open Day is the one thing every distance shares, so a link to any distance opens on a Day.
- The small calendar in the margin stays as it is, beside the distances, not replaced by them.
