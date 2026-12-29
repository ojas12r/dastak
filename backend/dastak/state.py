"""What a call remembers. LangGraph saves this after every step."""

from operator import add
from typing import Annotated, Literal, TypedDict


class Place(TypedDict):
    day: str  # 2027-01-01
    slot: str  # 09-11


class Outcome(TypedDict, total=False):
    """What the first two agents ask the decision agent to do."""

    do: Literal["book", "cancel", "no_answer", "stop", "hand_over"]
    why: str
    urgent: bool


class Call(TypedDict, total=False):
    call_id: str
    visit: dict  # the row from PostgreSQL when the call began
    language: str
    turns: Annotated[list[dict], add]  # the transcript: {"who": "agent" | "customer", "text": ...}

    say: list[str]  # lines waiting to be spoken
    topic: Literal["menu", "problem", "landmark", "time"]  # the question that is open
    asked: str  # what was said just before the last reply
    said: dict  # the last reply: {"kind": "key" | "speech" | "silence" | "no_answer", "value": ...}
    reading: dict | None  # what the model made of it
    misses: int  # replies in a row that didn't answer the open question

    confirmed: bool  # pressed 1 and hasn't taken it back
    moving: bool  # wants another time
    problem: str | None
    landmark: str | None
    place: Place | None  # the time they chose
    offered: list[Place]  # the times we just offered
    narrowed: bool  # an unclear time has already been answered with exact ones
    refused: bool  # said no to the times that were offered, once
    why: str  # how they came to this time, for the one-line reason

    outcome: Outcome | None
    human: dict | None  # set when a person has to take over
