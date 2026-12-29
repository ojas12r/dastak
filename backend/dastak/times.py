"""Turns "after lunch, maybe" into a slot that is really open. No model here, only the calendar.

A new time is always read back first, as an offer. The model can mishear "4 to 6" as "2 to 4", so nothing is moved
until the customer has heard the exact day and time and said yes.
"""

from dataclasses import dataclass, field
from datetime import date, timedelta

from . import book
from .config import SLOTS, today, tomorrow
from .lines import quote, when
from .reading import Reading
from .state import Place

DAYS_AHEAD = 7
WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")


@dataclass
class Time:
    """What to do next. Only one of the first four is set."""

    place: Place | None = None  # they agreed to this one
    offer: list[Place] = field(default_factory=list)  # ask them to agree to one of these
    refused: bool = False  # they said no to what was offered
    hand_over: str | None = None  # a person has to sort it out
    full: Place | None = None  # the time they wanted, if it was full
    why: str = ""  # for the one-line reason, when the time needs explaining


def choose(visit: dict, reading: Reading, offered: list[Place], narrowed: bool, said: str) -> Time | None:
    """What to do about the time in this reply. None if the reply doesn't mention one."""
    now = Place(day=visit["day"], slot=visit["slot"])

    # Their answer to what we just said: the offered times, or the time they already hold.
    choices = offered or [now]
    fits = [
        p for p in choices if p["slot"] in (reading.slots or [p["slot"]]) and date_of(reading.day) in (None, p["day"])
    ]
    if reading.answer == "no" and (fits or not reading.slots):
        return Time(refused=True)
    if len(fits) == 1 and (reading.answer == "yes" or (reading.slots and reading.sure)):
        return Time(place=fits[0])

    if not reading.slots and not reading.day:
        return None

    day = date.fromisoformat(date_of(reading.day) or visit["day"])
    if not today() < day <= today() + timedelta(days=DAYS_AHEAD):
        return Time(hand_over=f"Asked for {day:%A %d %B}, which is too far ahead to book on this call.")

    wanted = reading.slots or list(SLOTS)
    clear = reading.sure and len(wanted) == 1
    free = [s for s in wanted if s in open_to(visit, day)]
    if clear and free:
        exact = Place(day=day.isoformat(), slot=free[0])
        return Time(place=now) if exact == now else Time(offer=[exact])
    if narrowed and not clear:
        return Time(hand_over=f"Still no clear time after exact ones were offered. Last reply: {quote(said)}.")
    if free:
        offer = [Place(day=day.isoformat(), slot=s) for s in free[:2]]
        return Time(offer=offer, why=f"Said {quote(said)}, so was offered exact times.")
    full = Place(day=day.isoformat(), slot=wanted[0])
    return Time(offer=nearest(visit, full), full=full, why=f"Asked for {when(day, wanted[0], 'en')}, which was full.")


def open_to(visit: dict, day: date) -> list[str]:
    """Slots that this customer could have on a day: the open ones, and the one they already hold."""
    slots = set(book.open_slots(visit["appliance"], day))
    if day.isoformat() == visit["day"]:
        slots.add(visit["slot"])
    return sorted(slots)


def nearest(visit: dict, full: Place) -> list[Place]:
    """The closest open time on the same day, and the same time on the next day that has it."""
    day, at = date.fromisoformat(full["day"]), SLOTS.index(full["slot"])
    others = [s for s in book.open_slots(visit["appliance"], day) if s != full["slot"]]
    options = [Place(day=full["day"], slot=s) for s in sorted(others, key=lambda s: abs(SLOTS.index(s) - at))[:1]]
    for ahead in range(1, DAYS_AHEAD):
        later = day + timedelta(days=ahead)
        if full["slot"] in book.open_slots(visit["appliance"], later):
            return [*options, Place(day=later.isoformat(), slot=full["slot"])]
    return options


def date_of(day: str | None) -> str | None:
    """The date of "tomorrow" or "friday". A weekday means the next one, from tomorrow on."""
    if day is None:
        return None
    if day in WEEKDAYS:
        ahead = (WEEKDAYS.index(day) - tomorrow().weekday()) % 7
    else:
        ahead = 1 if day == "day_after_tomorrow" else 0
    return (tomorrow() + timedelta(days=ahead)).isoformat()
