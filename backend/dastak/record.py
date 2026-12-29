"""Plays the whole evening and saves it for the public site, which has no server: python -m dastak.record"""

import json

from . import book, evening, phone
from .config import BACKEND, MODEL, today
from .desk import desk
from .lines import line

SITE = BACKEND.parent / "frontend/src/data"


def save_lines() -> None:
    """The lines that the landing page speaks when a visitor picks up the phone."""
    meera = {"name": "Meera", "appliance": "washing_machine", "slot": "09-11"}
    said = {key: line(key, "en") for key in ("menu", "pressed_1", "pressed_3", "cancelled")}
    said["hello"] = line("hello", "en", **meera)
    said["ask_problem"] = line("ask_problem", "en", appliance="washing_machine")
    said["ask_when"] = line("ask_when", "en")
    said["wrong_key"] = line("wrong_key", "en", key="7")
    (SITE / "lines.json").write_text(json.dumps(said, ensure_ascii=False, indent=1) + "\n")


def main() -> None:
    phone.graph()
    book.reset()
    evening.log.reset()
    scripts = evening.scripts()
    recording = {"model": MODEL, "recorded": today().isoformat(), "before": desk(), "calls": []}
    while who := book.next_to_call():
        done = phone.play(who["id"], scripts.get(who["name"], {"answers": False}))
        recording["calls"].append(
            {
                "visit_id": who["id"],
                "name": who["name"],
                "turns": done["turns"],
                "paths": [step["path"] for step in done["steps"]],
                "readings": phone.readings(done["call_id"]),
                "waiting_for": done["waiting_for"],
                "desk": desk(),
            }
        )
        print(who["name"])
    SITE.mkdir(parents=True, exist_ok=True)
    (SITE / "evening.json").write_text(json.dumps(recording, ensure_ascii=False, indent=1) + "\n")
    save_lines()


if __name__ == "__main__":
    main()
