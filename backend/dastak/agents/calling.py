"""Calling agent: rings, reads out the menu, and deals with the key that was pressed."""

from .. import book
from ..lines import line
from ..state import Call

TRIES = 3


def menu_line(state: Call) -> str:
    return line("menu_waiting" if state["visit"]["status"] == "offered" else "menu", state["language"])


def dial(state: Call) -> dict:
    """Looks up the visit and starts the call, unless this customer asked us never to ring again."""
    visit = book.visit(state["visit"]["id"])
    visit["day"] = visit["day"].isoformat()
    start = {"visit": visit, "language": visit["language"], "topic": "menu", "misses": 0, "say": [], "outcome": None}
    if visit["do_not_call"]:
        return start | {"outcome": {"do": "stop", "why": "This number is marked do-not-call, so it wasn't rung."}}
    book.start_call(state["call_id"], visit["id"])
    hello = line(
        "hello_waiting" if visit["status"] == "offered" else "hello",
        visit["language"],
        name=visit["name_hi"] if visit["language"] == "hi" else visit["name"].split()[0],
        appliance=visit["appliance"],
        slot=visit["slot"],
    )
    return start | {"say": [hello, menu_line(start)]}


def menu(state: Call) -> dict:
    """1, 2, 3, any other key, silence, or nobody there. Speech goes to the detail agent instead."""
    kind, key, lang = state["said"]["kind"], state["said"]["value"], state["language"]
    if kind == "no_answer":
        return {"outcome": {"do": "no_answer", "why": "Nobody picked up."}}
    if key == "1":
        return {"confirmed": True, "misses": 0, "why": "Pressed 1.", "say": [line("pressed_1", lang)]}
    if key == "2":
        return {"outcome": {"do": "cancel", "why": "Pressed 2."}}
    if key == "3":
        return {"moving": True, "misses": 0, "why": "Pressed 3.", "say": [line("pressed_3", lang)]}

    misses = state["misses"] + 1
    if misses == TRIES:
        what = f"The last key was {key}." if key else "They said nothing."
        return {"outcome": {"do": "hand_over", "why": f"No valid choice after {TRIES} tries. {what}"}}
    sorry = line("wrong_key", lang, key=key) if key else line("heard_nothing", lang)
    return {"misses": misses, "say": [sorry, menu_line(state)]}
