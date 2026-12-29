"""Everything the desk page shows, in one object."""

from . import book, log
from .config import tomorrow


def desk() -> dict:
    calls = book.last_calls()
    return {
        "tomorrow": tomorrow().isoformat(),
        "technicians": book.technicians(),
        "visits": [_visit(v) | calls.get(v["id"], {"call_id": None, "on_the_phone": False}) for v in book.visits()],
        "waiting": book.waiting(),
        "cases": [_case(d) for d in log.cases_for_a_human()],
        "next": (book.next_to_call() or {}).get("id"),
    }


def _visit(v: dict) -> dict:
    shown = ("id", "name", "language", "appliance", "problem", "landmark", "status", "slot", "technician_id", "reason")
    standby = book.next_waiting(v["technician_id"], v["slot"]) if v["status"] == "on_hold" else None
    return {k: v[k] for k in shown} | {
        "day": v["day"].isoformat() if v["day"] else None,
        "do_not_call": v["do_not_call"],
        "standby": standby["name"] if standby else None,
    }


def _case(d: dict) -> dict:
    shown = ("call_id", "visit_id", "customer", "reason", "urgent", "settled")
    return {"id": str(d["_id"]), "question": d.get("question")} | {k: d[k] for k in shown}
