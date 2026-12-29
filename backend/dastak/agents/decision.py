"""Decision agent: changes the schedule, fills freed slots and sends cases to a person.

Every choice is made by rules, not by the model, and leaves a one-line reason. So the same evening always
gives the same schedule.
"""

from datetime import date

from .. import book, log, times
from ..lines import APPLIANCE, line, offer_line, when
from ..state import Call

CALL_TRIES = 2


def decide(state: Call) -> dict:
    """Carries out what the other two agents found out, and picks the last words of the call."""
    outcome, visit, language = state["outcome"], state["visit"], state["language"]
    why, call_id = outcome["why"], state["call_id"]
    book.save_details(visit["id"], state.get("problem"), state.get("landmark"))
    say = list(state["say"])

    match outcome["do"]:
        case "book":
            return _book(state, say)

        case "cancel":
            release(visit, why, call_id)
            return {"say": [*say, line("declined" if visit["status"] == "offered" else "cancelled", language)]}

        case "no_answer":
            return _no_answer(visit, why, call_id)

        case "stop":
            book.do_not_call(visit["customer_id"])
            goodbye = [*say, line("stop", language)]
            if visit["status"] == "offered":  # nothing was booked yet, so there is nothing to settle
                release(visit, why, call_id)
                return {"say": goodbye}
            reason = f"{why} They won’t be called again. They didn’t cancel, so a person decides about the visit."
            return {"say": goodbye, "human": hold(visit, reason, call_id)}

        case "hand_over":
            urgent = outcome.get("urgent", False)
            goodbye = line("danger" if urgent else "to_a_person", language)
            return {"say": [*say, goodbye], "human": hold(visit, why, call_id, urgent)}


def _book(state: Call, say: list[str]) -> dict:
    visit, place, language = state["visit"], state["place"], state["language"]
    day, slot, why = date.fromisoformat(place["day"]), place["slot"], state["outcome"]["why"]
    english = when(day, slot, "en")

    if place == {"day": visit["day"], "slot": visit["slot"]}:
        reason = f"{why} {'Takes' if visit['status'] == 'offered' else 'Keeps'} {english}.".strip()
        book.set_status(visit["id"], "confirmed", reason)
        log.save_decision(visit, "confirmed", reason, call_id=state["call_id"])
    else:
        reason = f"{why} Moved to {english}.".strip()
        if not book.move(visit["id"], day, slot, reason):  # someone else booked it during this call
            offered = times.nearest(visit, place)
            sorry = [line("just_taken", language), offer_line(offered, language)]
            return {"outcome": None, "place": None, "offered": offered, "topic": "time", "say": [*say, *sorry]}
        log.save_decision(visit, "moved", reason, call_id=state["call_id"])
        fill(visit["technician_id"], date.fromisoformat(visit["day"]), visit["slot"])
    now = book.visit(visit["id"])
    technician = now["technician_hi"] if language == "hi" else now["technician"].split()[0]
    goodbye = line("booked", language, technician=technician, when=when(day, slot, language))
    return {"say": [*say, goodbye]}


def _no_answer(visit: dict, why: str, call_id: str) -> dict:
    if visit["status"] == "offered":
        release(visit, f"{why} The slot goes to the next person waiting.", call_id)
        return {}
    if book.missed_calls(visit["id"]) + 1 < CALL_TRIES:  # this call isn't counted yet
        log.save_decision(visit, "ring_again", f"{why} We ring once more after the other calls.", call_id=call_id)
        return {}
    reason = "Didn’t pick up, twice. On hold, so that nobody travels to a locked door."
    return {"human": hold(visit, reason, call_id)}


def hold(visit: dict, reason: str, call_id: str | None = None, urgent: bool = False) -> dict:
    """Keeps the slot, marks it as not ready to go, and sends the case to a person."""
    book.set_status(visit["id"], "on_hold", reason)
    log.save_decision(visit, "on_hold", reason, call_id=call_id, human=True, urgent=urgent)
    return {"reason": reason, "urgent": urgent}


def release(visit: dict, reason: str, call_id: str | None = None) -> None:
    """Takes a visit off the schedule and gives its slot to someone who is waiting."""
    offered = visit["status"] == "offered"
    if offered:
        book.back_to_waiting(visit["id"], visit["slot"])
    book.cancel(visit["id"])
    log.save_decision(visit, "declined" if offered else "cancelled", reason, call_id=call_id)
    fill(visit["technician_id"], date.fromisoformat(visit["day"]), visit["slot"])


def fill(technician_id: int, day: date, slot: str) -> None:
    """Offers a freed slot to the first person waiting who fits. They are rung before it is theirs."""
    technician = next(t for t in book.technicians() if t["id"] == technician_id)
    who, english = technician["name"].split()[0], when(day, slot, "en")
    first = book.next_waiting(technician_id, slot)
    if first is None:
        skills = " or ".join(APPLIANCE[s][0] for s in technician["skills"])
        nobody = {"id": None, "name": technician["name"]}
        log.save_decision(nobody, "left_open", f"{who}’s {english} stays open: nobody waiting for a {skills} fits it.")
        return
    reason = f"First in line for a {APPLIANCE[first['appliance']][0]} repair who can do {english} with {who}."
    visit_id = book.offer(first, technician_id, day, slot, reason)
    if visit_id:
        log.save_decision({"id": visit_id, "name": first["name"]}, "offered", reason)


def settle(visit_id: int, order: dict) -> str | None:
    """Carries out what a person decided: keep, move or release. Returns the problem if it can't be done."""
    visit = book.visit(visit_id)
    visit["day"] = visit["day"].isoformat()
    by = order.get("by", "The team")
    note = f": {order['note']}" if order.get("note") else ""
    if order["do"] == "keep":
        book.set_status(visit_id, "confirmed", f"{by} confirmed it{note}.")
        log.save_decision(visit, "confirmed", f"{by} confirmed it{note}.")
    elif order["do"] == "release":
        release(visit, f"{by} released it{note}.")
    elif order["do"] == "move":
        day = date.fromisoformat(order["day"])
        if not book.move(visit_id, day, order["slot"], f"{by} moved it{note}."):
            return "That slot is full"
        log.save_decision(visit, "moved", f"{by} moved it to {when(day, order['slot'], 'en')}{note}.")
        fill(visit["technician_id"], date.fromisoformat(visit["day"]), visit["slot"])
    else:
        return f"Unknown order: {order['do']}"
    return None
