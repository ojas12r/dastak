"""Detail agent: finds out the problem, the landmark and the time, and answers questions on the way.

It has three steps in the graph: read the reply, answer a question if there was one, then take in the
details and ask for the next thing that is missing.
"""

import logging
from datetime import date

from .. import faq, log, rules, times
from ..lines import language_of, line, offer_line, quote, when
from ..reading import ModelDown, Reading, read
from ..state import Call
from .calling import menu_line

TRIES = 2


# Step 1


def read_reply(state: Call) -> dict:
    """Turns the reply into JSON. The two fixed rules go first, so they work even when the model doesn't."""
    said = state["said"]
    if said["kind"] != "speech":
        return {"reading": None}  # silence, or a key when we asked for words
    text, call_id, turn = said["value"], state["call_id"], len(state["turns"])
    language = language_of(text, state["language"])

    if rules.is_danger(text):
        log.save_reading(call_id, turn, text, "rule", {"danger": True})
        return {"language": language, "outcome": _danger(text)}
    if rules.is_stop(text):
        log.save_reading(call_id, turn, text, "rule", {"wants": "stop_calls"})
        return {"language": language, "outcome": _stop(text)}

    try:
        reading = read(text, state["asked"], state["visit"]["appliance"])
    except ModelDown as error:
        log.save_reading(call_id, turn, text, "nobody", {"error": str(error)})
        return {"language": language, "outcome": _hand_over("The model that reads replies isn’t answering.")}
    log.save_reading(call_id, turn, text, "model", reading.model_dump())

    if reading.danger:  # the model is a second net for what the rules missed
        return {"language": language, "outcome": _danger(text)}
    if reading.wants == "stop_calls":
        return {"language": language, "outcome": _stop(text)}
    return {"language": language, "reading": reading.model_dump()}


# Step 2, only if they asked something


def answer(state: Call) -> dict:
    """Answers from the FAQ. What isn't in there goes to a person, and the call carries on."""
    question, visit, language = state["reading"]["question"], state["visit"], state["language"]
    try:
        found = faq.answer(question, visit["appliance"], language)
    except ModelDown as error:
        logging.warning("The FAQ could not be searched: %s", error)
        found = faq.Answer(text=None, complete=False, source=None)
    if found.complete:
        return {"say": [*state["say"], found.text]}
    log.save_decision(
        visit,
        "question",
        f"Asked {quote(question)}. The FAQ and price list don’t answer that, so a person calls back.",
        call_id=state["call_id"],
        human=True,
        question=question,
    )
    known = [line("known_part", language), found.text] if found.text else []
    return {"say": [*state["say"], line("unknown", language), *known]}


# Step 3


def detail(state: Call) -> dict:
    """Takes in what was read, then asks for the next missing thing, or passes the call to the decision agent."""
    call: Call = {**state, "say": list(state["say"])}
    came_from_menu = state["topic"] == "menu" and state["said"]["kind"] == "key"
    if state.get("reading"):
        understood = _take_in(call, Reading(**state["reading"]))
    else:
        understood = came_from_menu
    call["misses"] = 0 if understood else state["misses"] + 1
    if not call.get("outcome"):
        _ask_next(call)
    return {key: value for key, value in call.items() if key != "turns" and value != state.get(key)}


def _take_in(call: Call, reading: Reading) -> bool:
    """Puts one reading into the call. Returns False if it told us nothing."""
    topic, visit, said = call["topic"], call["visit"], call["said"]["value"]

    if reading.wants == "cancel":
        call["outcome"] = {"do": "cancel", "why": f"Said {quote(said)}."}
        return True
    if topic == "problem" and reading.appliance not in (None, visit["appliance"]):
        call["outcome"] = _hand_over(f"Booked for a {visit['appliance']}, but talked about a {reading.appliance}.")
        return True

    call["problem"] = reading.problem or call.get("problem")
    call["landmark"] = reading.landmark or call.get("landmark")
    understood = bool(reading.problem or reading.landmark or reading.question)

    # "Actually, I will not be home": the last thing they say counts, not the key they pressed.
    refused = topic == "time" and reading.answer == "no" and not call.get("offered")
    if (reading.wants == "change" and not reading.problem) or refused:
        if call.get("confirmed"):
            call["why"] = f"Pressed 1, then said {quote(said)}."
            if not (reading.slots or reading.day):
                call["say"].append(line("not_home", call["language"]))
        call.update(confirmed=False, moving=True, place=None)
        understood = True
    elif topic == "menu" and reading.answer == "yes":
        call["confirmed"] = understood = True

    named_a_time = bool(reading.slots or reading.day)
    if topic == "time" or (named_a_time and (topic == "menu" or call.get("moving"))):
        understood = _take_in_time(call, reading) or understood
    return understood


def _take_in_time(call: Call, reading: Reading) -> bool:
    if call.get("moving") and not call.get("offered") and not reading.slots and not reading.day:
        return False  # they want another time but haven't named one yet
    said = call["said"]["value"]
    time = times.choose(call["visit"], reading, call.get("offered") or [], call.get("narrowed", False), said)
    if time is None:
        return False
    if time.hand_over:
        call["outcome"] = _hand_over(f"{call.get('why', '')} {time.hand_over}".strip())
        return True
    if time.refused:
        if call.get("refused"):
            call["outcome"] = _hand_over(f"{call.get('why', '')} Said no to the open times, twice.".strip())
        call.update(offered=[], moving=True, refused=True)
        return True
    if time.full:
        full = when(date.fromisoformat(time.full["day"]), time.full["slot"], call["language"])
        call["say"].append(line("full", call["language"], when=full))
    call.update(place=time.place, offered=time.offer)
    if time.offer:
        call["narrowed"] = call.get("narrowed", False) or not (reading.sure and len(reading.slots) == 1)
    if time.why:
        call["why"] = time.why
    return True


def _ask_next(call: Call) -> None:
    """Asks for the first thing that is still missing. When nothing is, the decision agent takes over."""
    language, visit, say = call["language"], call["visit"], call["say"]
    if call["misses"] == TRIES:
        call["outcome"] = _hand_over(f"Couldn’t make out the answer about the {call['topic']}, twice in a row.")
        return
    if call["misses"]:
        say.append(line("heard_nothing", language))

    decided = call.get("confirmed") or call.get("moving") or call.get("place") or call.get("offered")
    if call["topic"] == "menu" and not decided:
        say.append(menu_line(call))
    elif call.get("offered"):
        say.append(offer_line(call["offered"], language))
        call["topic"] = "time"
    elif call.get("moving") and not call.get("place"):
        say.append(line("ask_when", language))
        call["topic"] = "time"
    elif not call.get("problem"):
        say.append(line("ask_problem", language, appliance=visit["appliance"]))
        call["topic"] = "problem"
    elif not call.get("landmark"):
        say.append(line("ask_landmark", language))
        call["topic"] = "landmark"
    elif not call.get("place"):
        now = when(date.fromisoformat(visit["day"]), visit["slot"], language)
        say.append(line("ask_suits", language, when=now))
        call["topic"] = "time"
    else:
        call["outcome"] = {"do": "book", "why": call.get("why", "")}


def _hand_over(why: str) -> dict:
    return {"do": "hand_over", "why": why}


def _danger(said: str) -> dict:
    return {"do": "hand_over", "why": f"Said {quote(said)}, which may be dangerous.", "urgent": True}


def _stop(said: str) -> dict:
    return {"do": "stop", "why": f"Said {quote(said)}."}
