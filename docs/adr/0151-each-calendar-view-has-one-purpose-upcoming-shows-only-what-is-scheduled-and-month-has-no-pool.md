---
status: accepted
amends: ADR 0063 (in part — the pool as a drawer in every view but Upcoming, and Upcoming listing the day's work)
---

# Each Calendar view has one purpose: Upcoming shows only what is scheduled, and Month has no pool

ADR 0063 made one Calendar with five views. They ended up showing the same things at five scales. Each now has one job, and shows what that job needs.

- **Upcoming** reads what is scheduled: things that are their own time, and work only through its Time blocks.
- **Day** says what is next, and brings the plan back in line with what happened.
- **Week** and **3 Day** plan the short term: they hold the pool, and show the free stretches it can fill.
- **Month** plans ahead and moves Events. It has no pool. Tasks and Chores are a count on each day until switched on.

A Calendar embedded in a Module keeps listing all of that Module's work: House's holds only Chores, and these rules would empty it.

## Considered options

- **Keep work that has a day in Upcoming**: rejected. A day is an intention; the list is for what has an hour.
- **Hide work in Month entirely**: rejected. The count says how loaded a day is.

## Consequences

- Overdue work from before Month's grid was listed only beside Month. It is in the pool of Day and Week.
