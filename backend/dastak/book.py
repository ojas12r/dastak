"""PostgreSQL: who is booked, where and with whom. Every write to it is in this file."""

import json
from datetime import date

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .config import BACKEND, POSTGRES_URL, SLOTS, tomorrow

pool = ConnectionPool(POSTGRES_URL, open=False, max_size=10, kwargs={"row_factory": dict_row, "autocommit": True})

VISIT = """
    SELECT v.id, v.customer_id, v.appliance, v.problem, v.landmark, v.status,
           c.name, c.name_hi, c.language, c.do_not_call_at IS NOT NULL AS do_not_call,
           s.day, s.slot, s.technician_id, t.name AS technician, t.name_hi AS technician_hi, s.reason
    FROM visits v
    JOIN customers c ON c.id = v.customer_id
    LEFT JOIN schedule s ON s.visit_id = v.id
    LEFT JOIN technicians t ON t.id = s.technician_id
"""


def _all(sql: str, values: tuple = ()) -> list[dict]:
    with pool.connection() as db:
        return db.execute(sql, values).fetchall()


def _one(sql: str, values: tuple = ()) -> dict | None:
    with pool.connection() as db:
        return db.execute(sql, values).fetchone()


# Setting up


def reset(people: dict | None = None) -> None:
    """Empties the database and fills it with the mock evening."""
    people = people or json.loads((BACKEND / "data/people.json").read_text())
    with pool.connection() as db, db.transaction():
        db.execute(
            "DROP TABLE IF EXISTS schedule, call_responses, calls, waiting_list, visits, technicians, customers CASCADE"
        )
        db.execute((BACKEND / "queries/schema.sql").read_text())
        technicians = {
            t["name"]: db.execute(
                "INSERT INTO technicians (name, name_hi, skills) VALUES (%s, %s, %s) RETURNING id",
                (t["name"], t["name_hi"], t["skills"]),
            ).fetchone()["id"]
            for t in people["technicians"]
        }

        def customer(p: dict, n: int) -> int:
            phone = f"+91 00000 {n:05}"  # no Indian mobile number starts with 0, so nobody can be rung by mistake
            return db.execute(
                "INSERT INTO customers (name, name_hi, phone, language) VALUES (%s, %s, %s, %s) RETURNING id",
                (p["name"], p["name_hi"], phone, p["language"]),
            ).fetchone()["id"]

        for n, p in enumerate(people["booked"], 1):
            visit = db.execute(
                "INSERT INTO visits (customer_id, appliance) VALUES (%s, %s) RETURNING id",
                (customer(p, n), p["appliance"]),
            ).fetchone()["id"]
            db.execute(
                "INSERT INTO schedule (visit_id, technician_id, day, slot, reason) VALUES (%s, %s, %s, %s, %s)",
                (visit, technicians[p["technician"]], tomorrow(), p["slot"], "Booked before the calls"),
            )
        for n, p in enumerate(people["waiting"], 1):
            db.execute(
                """INSERT INTO waiting_list (customer_id, appliance, slots, joined_at)
                   VALUES (%s, %s, %s, now() - make_interval(hours => %s))""",
                (customer(p, 100 + n), p["appliance"], p["slots"], 48 - n),
            )


def is_set_up() -> bool:
    return _one("SELECT to_regclass('schedule') IS NOT NULL AS there")["there"]


# Reading


def visit(visit_id: int) -> dict:
    return _one(VISIT + " WHERE v.id = %s", (visit_id,))


def visits() -> list[dict]:
    return _all(VISIT + " ORDER BY v.id")


def technicians() -> list[dict]:
    return _all("SELECT id, name, skills FROM technicians ORDER BY id")


def waiting() -> list[dict]:
    return _all(
        """SELECT w.id, c.name, w.appliance, w.slots, w.visit_id
           FROM waiting_list w JOIN customers c ON c.id = w.customer_id ORDER BY w.joined_at"""
    )


def schedule(day: date | None = None) -> list[dict]:
    return _all(VISIT + " WHERE s.day = %s ORDER BY s.technician_id, s.slot", (day or tomorrow(),))


def schedule_query() -> list[dict]:
    """The query that the assignment asks for, run from its own file."""
    return _all((BACKEND / "queries/tomorrow.sql").read_text())


def open_slots(appliance: str, day: date) -> list[str]:
    """The slots on a day when at least one technician who can repair this appliance is free."""
    rows = _all(
        """SELECT DISTINCT slot
           FROM technicians t CROSS JOIN unnest(%s::text[]) AS slot
           WHERE %s = ANY (t.skills)
             AND NOT EXISTS (SELECT 1 FROM schedule s
                             WHERE s.technician_id = t.id AND s.day = %s AND s.slot = slot.slot)
           ORDER BY slot""",
        (list(SLOTS), appliance, day),
    )
    return [r["slot"] for r in rows]


def next_waiting(technician_id: int, slot: str) -> dict | None:
    """The first person on the waiting list whom this technician can help at this time."""
    return _one(
        """SELECT w.id, w.customer_id, w.appliance, c.name
           FROM waiting_list w
           JOIN customers c ON c.id = w.customer_id
           JOIN technicians t ON t.id = %s
           WHERE w.visit_id IS NULL AND c.do_not_call_at IS NULL
             AND w.appliance = ANY (t.skills) AND %s = ANY (w.slots)
           ORDER BY w.joined_at LIMIT 1""",
        (technician_id, slot),
    )


def next_to_call() -> dict | None:
    """Offers from the waiting list first, then bookings, then second tries. Never a number marked do-not-call."""
    return _one(
        """SELECT v.id, c.name
           FROM visits v
           JOIN customers c ON c.id = v.customer_id
           LEFT JOIN calls k ON k.visit_id = v.id
           WHERE v.status IN ('offered', 'booked') AND c.do_not_call_at IS NULL
           GROUP BY v.id, c.name
           HAVING count(k.id) FILTER (WHERE k.ended_at IS NULL) = 0
           ORDER BY v.status = 'offered' DESC, count(k.id), v.id
           LIMIT 1"""
    )


def missed_calls(visit_id: int) -> int:
    return _one("SELECT count(*) AS n FROM calls WHERE visit_id = %s AND outcome = 'no_answer'", (visit_id,))["n"]


def last_calls() -> dict[int, dict]:
    """The latest call to each visit, and whether it is still going on."""
    rows = _all(
        """SELECT DISTINCT ON (visit_id) visit_id, id, ended_at IS NULL AS open
           FROM calls ORDER BY visit_id, started_at DESC"""
    )
    return {r["visit_id"]: {"call_id": r["id"], "on_the_phone": r["open"]} for r in rows}


def responses(call_id: str) -> list[dict]:
    return _all("SELECT turn, kind, value FROM call_responses WHERE call_id = %s ORDER BY turn", (call_id,))


# Writing


def start_call(call_id: str, visit_id: int) -> None:
    with pool.connection() as db:
        db.execute("INSERT INTO calls (id, visit_id) VALUES (%s, %s) ON CONFLICT (id) DO NOTHING", (call_id, visit_id))


def end_call(call_id: str, outcome: str) -> None:
    with pool.connection() as db:
        db.execute("UPDATE calls SET ended_at = now(), outcome = %s WHERE id = %s", (outcome, call_id))


def save_response(call_id: str, turn: int, kind: str, value: str | None) -> None:
    with pool.connection() as db:
        db.execute(
            "INSERT INTO call_responses (call_id, turn, kind, value) VALUES (%s, %s, %s, %s) ON CONFLICT DO NOTHING",
            (call_id, turn, kind, value),
        )


def save_details(visit_id: int, problem: str | None, landmark: str | None) -> None:
    with pool.connection() as db:
        db.execute(
            "UPDATE visits SET problem = COALESCE(%s, problem), landmark = COALESCE(%s, landmark) WHERE id = %s",
            (problem, landmark, visit_id),
        )


def set_status(visit_id: int, status: str, reason: str) -> None:
    """Confirms a visit or puts it on hold where it already is."""
    with pool.connection() as db, db.transaction():
        db.execute("UPDATE visits SET status = %s WHERE id = %s", (status, visit_id))
        db.execute("UPDATE schedule SET reason = %s WHERE visit_id = %s", (reason, visit_id))


def move(visit_id: int, day: date, slot: str, reason: str) -> bool:
    """Moves a visit and confirms it. Returns False if the slot is full.

    It is one UPDATE per technician tried. If someone else books the slot first, PostgreSQL refuses the
    UPDATE (one_visit_per_slot) and the customer still has the old slot. Nobody can end up with none.
    """
    now = visit(visit_id)
    candidates = _all(
        "SELECT id FROM technicians WHERE %s = ANY (skills) ORDER BY id <> %s, id",  # same technician first
        (now["appliance"], now["technician_id"]),
    )
    for technician in candidates:
        try:
            with pool.connection() as db, db.transaction():
                db.execute(
                    "UPDATE schedule SET technician_id = %s, day = %s, slot = %s, reason = %s WHERE visit_id = %s",
                    (technician["id"], day, slot, reason, visit_id),
                )
                db.execute("UPDATE visits SET status = 'confirmed' WHERE id = %s", (visit_id,))
            return True
        except psycopg.errors.UniqueViolation:
            continue
    return False


def cancel(visit_id: int) -> None:
    """Takes a visit off the schedule, which frees its slot."""
    with pool.connection() as db, db.transaction():
        db.execute("DELETE FROM schedule WHERE visit_id = %s", (visit_id,))
        db.execute("UPDATE visits SET status = 'cancelled' WHERE id = %s", (visit_id,))


def offer(waiting: dict, technician_id: int, day: date, slot: str, reason: str) -> int | None:
    """Holds a slot for someone on the waiting list until they have been rung. None if it was just taken."""
    try:
        with pool.connection() as db, db.transaction():
            visit_id = db.execute(
                "INSERT INTO visits (customer_id, appliance, status) VALUES (%s, %s, 'offered') RETURNING id",
                (waiting["customer_id"], waiting["appliance"]),
            ).fetchone()["id"]
            db.execute(
                "INSERT INTO schedule (visit_id, technician_id, day, slot, reason) VALUES (%s, %s, %s, %s, %s)",
                (visit_id, technician_id, day, slot, reason),
            )
            db.execute("UPDATE waiting_list SET visit_id = %s WHERE id = %s", (visit_id, waiting["id"]))
        return visit_id
    except psycopg.errors.UniqueViolation:
        return None


def back_to_waiting(visit_id: int, slot: str) -> None:
    """They didn't take the offer: they stay on the list, but aren't offered this time again."""
    with pool.connection() as db:
        db.execute(
            "UPDATE waiting_list SET visit_id = NULL, slots = array_remove(slots, %s) WHERE visit_id = %s",
            (slot, visit_id),
        )


def do_not_call(customer_id: int) -> None:
    with pool.connection() as db:
        db.execute(
            "UPDATE customers SET do_not_call_at = COALESCE(do_not_call_at, now()) WHERE id = %s", (customer_id,)
        )
