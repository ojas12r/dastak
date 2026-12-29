# Dastak: design

**Why.** Shramii's two-day assignment: phone ten customers the evening before a repair visit, so that technicians don't reach locked or unready homes. *Dastak* is Hindi for a knock on the door.

**Idea.** The model only reads what people say. Plain code decides what happens, and the database refuses what must never happen.

## Rules for the eight cases

| Case | Rule |
|---|---|
| 1. Wrong key | Save it, say which keys work, ask again. After three misses, a person takes over |
| 2. No answer | Ring twice. Still nothing: the visit goes on hold, the best fit from the waiting list is named as standby, and a person decides. The slot is never given away without that |
| 3. Confirms, then "I will not be home" | What they say later beats the key. The confirmation is withdrawn, and they are asked for a new time. The old slot is kept until they move or cancel |
| 4. "After lunch, maybe" | Never guess. Offer the times after lunch that are really open. Still vague: a person |
| 5. Slot is full | Full means that nobody who can do this repair is free then. Say so, offer the nearest open times, keep the old slot until the new one is booked |
| 6. Burning smell | A fixed rule, before any model. Read out the safety line, hold the slot, pass to a person as urgent |
| 7. Repair cost | Not in the price list, so say so and pass the question to a person. The visit itself still goes ahead |
| 8. "Do not call me again" | A fixed rule. Stop, mark the number, never ring it again, not even from the waiting list. It isn't a cancellation, so a person settles the visit |

## Parts

- **Call graph** (LangGraph): calling agent, detail agent, decision agent. It pauses for each reply and for each handoff.
- **Evening graph** (LangGraph): picks who to ring next, runs the call graph, and stops when nobody is left. Freed slots add people from the waiting list to the calls.
- **PostgreSQL** holds what must be true. **MongoDB** holds what was said and why.

## Approaches considered

- *The model decides the schedule.* Rejected: a different answer each time, and hard to defend.
- *One graph for the whole evening, with every pause inside it.* Rejected: one slow customer would block the rest.
- *Model reads, code decides, one graph per call.* Picked.

## Not doing

Real phone calls, model training, payments, sign-in.
