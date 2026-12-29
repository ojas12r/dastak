"""The schedule: nothing is booked twice, and freed slots go to the right person."""

from concurrent.futures import ThreadPoolExecutor

import psycopg
import pytest
from dastak import book, log, phone
from dastak.config import tomorrow


def test_twenty_people_want_one_slot_and_one_gets_it():
    """Real connections, all at once. Only Deepak is free from 2 to 4, and PostgreSQL lets one booking through."""
    people = {
        "technicians": [{"name": "Deepak Verma", "name_hi": "दीपक", "skills": ["geyser"]}],
        "booked": [],
        "waiting": [
            {"name": f"Person {n}", "name_hi": "", "language": "en", "appliance": "geyser", "slots": ["14-16"]}
            for n in range(20)
        ],
    }
    book.reset(people)
    waiting = book._all("SELECT id, customer_id, appliance FROM waiting_list")
    with ThreadPoolExecutor(20) as crowd:
        won = list(crowd.map(lambda w: book.offer(w, 1, tomorrow(), "14-16", "Race"), waiting))
    assert sum(v is not None for v in won) == 1
    assert len(book.schedule()) == 1
    assert len(book.visits()) == 1  # the nineteen others left nothing behind


def test_two_moves_into_the_last_open_slot(ids):
    """Farhan and Vikram both want Deepak's 2 to 4. One gets it, and the other still has the old slot."""
    before = {n: book.visit(ids[n])["slot"] for n in ("Farhan", "Vikram")}
    with ThreadPoolExecutor(2) as both:
        moved = dict(
            zip(before, both.map(lambda n: book.move(ids[n], tomorrow(), "14-16", "Race"), before), strict=False)
        )
    assert sorted(moved.values()) == [False, True]
    for name, got_it in moved.items():
        assert book.visit(ids[name])["slot"] == ("14-16" if got_it else before[name])


def test_the_database_itself_refuses_a_second_booking(ids):
    with pytest.raises(psycopg.errors.UniqueViolation, match="one_visit_per_slot"), book.pool.connection() as db:
        db.execute("UPDATE schedule SET technician_id = 1, slot = '09-11' WHERE visit_id = %s", (ids["Rakesh"],))


def test_a_freed_slot_goes_to_the_first_who_fits_and_they_are_rung_first(ring):
    ring("Farhan", "3", "2 to 4", "Yes", "It doesn't spin", "Near the metro")
    offer = book.next_to_call()
    assert offer["name"] == "Arun Pillai"  # Kavita joined earlier, but Imran can't repair a fridge
    assert book.visit(offer["id"])["status"] == "offered"


def test_a_declined_offer_goes_to_the_next_person(ring):
    ring("Farhan", "3", "2 to 4", "Yes", "It doesn't spin", "Near the metro")
    phone.reply(phone.start(book.next_to_call()["id"])["call_id"], "key", "2")
    arun = next(w for w in book.waiting() if w["name"] == "Arun Pillai")
    assert (arun["visit_id"], arun["slots"]) == (None, ["11-13"])  # still waiting, not offered 4 to 6 again
    assert book.next_to_call()["name"] == "Salma Sheikh"


def test_an_offer_nobody_picks_up_goes_to_the_next_person(ring):
    ring("Farhan", "3", "2 to 4", "Yes", "It doesn't spin", "Near the metro")
    phone.reply(phone.start(book.next_to_call()["id"])["call_id"], "no_answer")
    assert book.next_to_call()["name"] == "Salma Sheikh"


def test_a_slot_nobody_fits_stays_open_with_a_reason(ring):
    book.do_not_call(book.next_waiting(2, "11-13")["customer_id"])  # Kavita was the only one for Sunita
    ring("Harpreet", "2")
    assert "stays open" in log.decisions(action="left_open")[0]["reason"]


def test_every_decision_has_a_one_line_reason(ring):
    ring("Neha", "2")
    ring("Meera", "1", "It doesn't spin", "Near the metro", "Yes")
    for decision in log.decisions():
        assert decision["reason"] and "\n" not in decision["reason"]
    assert all(v["reason"] for v in book.schedule())


def test_schedule_query_lists_tomorrow_by_technician():
    rows = book.schedule_query()
    assert len(rows) == 10
    assert [r["technician"] for r in rows] == sorted(
        [r["technician"] for r in rows], key=["Imran Khan", "Sunita Rao", "Deepak Verma"].index
    )
