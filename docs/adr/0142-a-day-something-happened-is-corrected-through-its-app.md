---
status: accepted
amends: ADR 0110 (in part — a work's Started, Finished and Acquired days can be corrected on its page and in its Peek, not only stamped by a transition)
---

# A day something happened is corrected through its App

Apps stamp the day something was done when it is ticked. People often tick late, so the Daylog, streaks and yearly counts told the wrong day, and a guarded day (ADR 0019) could not be put right.

So **a day that records when something happened in the person's life can be corrected afterwards, through an operation of the App that owns it**: a work started, finished or acquired, a Part read, a Task completed, a Chore done, a Project started or ended, a Milestone reached, a Stat's Entry, a Life Level Completion. It is corrected on the item's page and in its Peek. What derives from the day follows at once, past Daylogs included.

A day that records Lifeline's own bookkeeping (added, slotted, captured, hung), one an instrument measured (a Workout Session's clock), and one that plans (a Chore's anchor) stay automatic.

The guarded days stay guarded. The App's operation refuses a day still to come, and an end before its start; it never moves another day to make the order fit. Only a work's days can be cleared, for "I don't remember when": every other such record is the day, and emptying it would mean it did not happen, which has an operation of its own.

## Considered options

- **Unguard the days.** Rejected: any Base edit could set a day to come, or two ticks of one Chore on one day.
- **Ask for the day before finishing.** Rejected: today is right most of the time. Finishing stays one tap, with another day offered right after.
- **Edit from the Daylog.** Rejected: the line would vanish from the day being read, and every App would need an editor inside another App's block. The line leads to the item instead.
- **Accept any order.** Rejected: it keeps histories that finished before they started.

## Consequences

- A past Day's Daylog can change after the Day was written. The person's own words never do.
- Streaks, XP, levels and due days can move backwards as well as forwards, as ADR 0026 already accepts for a changed Difficulty.
- A new App stamping a day decides which kind it is, and offers the correction for the first kind.
