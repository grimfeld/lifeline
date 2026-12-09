---
status: accepted
amends: ADR 0131 (in part — an Exchange may be in person, and still counts as Talked, never Seen)
---

# A talk in person is an Exchange kind, and counts as Talked, not Seen

ADR 0131 made the Exchange a call, video call, message or letter, and left meeting someone to the Event. That misses the talks that happen face to face without being a moment worth putting on the Calendar: the neighbour met at the bakery, the long chat with Mum on a visit. Logging those as Events fills the time Surfaces with what was never planned, the reason 0131 gave for keeping calls off them, and what was said has nowhere dated to live.

So the Exchange gains a fifth kind, **In person**, the last offered; Call stays the default. Like every Exchange it is on a day, never a time and never a day to come; it counts as **Talked** for its People and reports one line to the Daylog ("Talked with Grandma").

## Considered options

- **Log it as an Event (as 0131 stands).** Rejected for 0131's own reason: an Event is a moment on the time Surfaces, and a chance meeting logged afterwards is not.
- **Count an in-person Exchange as Seen, or as both.** Rejected: Seen counts Events, "we were at something together", and one family per source type keeps Reports simple to read. Drifting already reads the later of Seen and Talked, so a talk in person brings someone back into touch either way.
- **A separate type for talks in person.** Rejected: it would repeat the Exchange's fields, rules and screens for one difference of kind.

## Consequences

- Last seen does not move for a talk in person; Last talked does.
- Its title reads "In person · Grandma"; Drifting says "in person · N days ago".
