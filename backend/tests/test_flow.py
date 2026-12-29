"""The graph: pausing, resuming, handing over to a person, and the rest of the conversation."""

import pytest
from dastak import book, log, phone

DETAILS = ("It doesn't spin", "Near the metro")


def test_a_call_survives_a_restart(ring, monkeypatch):
    now = ring("Meera", "1", "It doesn't spin")
    monkeypatch.setattr(phone, "_graph", None)  # a new process, with nothing in memory
    now = phone.reply(now["call_id"], "speech", "Near the metro")
    assert "Does that suit you" in now["say"][0]
    assert len(book.responses(now["call_id"])) == 3  # nothing was saved twice


@pytest.mark.parametrize(
    ("order", "status", "slot"),
    [
        ({"do": "keep"}, "confirmed", "14-16"),
        ({"do": "move", "slot": "16-18"}, "confirmed", "16-18"),
        ({"do": "release"}, "cancelled", None),
    ],
)
def test_a_person_settles_a_case(ring, ids, order, status, slot):
    now = ring("Lakshmi", "1", "There is a burning smell from it")
    if order["do"] == "move":
        order = order | {"day": book.visit(ids["Lakshmi"])["day"].isoformat()}
    done = phone.settle(now["call_id"], order | {"by": "Priya", "note": "spoke to her"})
    assert done["waiting_for"] is None
    assert (book.visit(ids["Lakshmi"])["status"], book.visit(ids["Lakshmi"])["slot"]) == (status, slot)
    assert log.cases_for_a_human(open_only=True) == []
    assert any("Priya" in d["reason"] for d in log.decisions())


def test_a_settled_case_cannot_be_settled_twice(ring):
    now = ring("Lakshmi", "1", "There is a burning smell from it")
    phone.settle(now["call_id"], {"do": "keep"})
    with pytest.raises(ValueError):
        phone.settle(now["call_id"], {"do": "release"})


def test_two_unclear_answers_go_to_a_person(ring):
    now = ring("Meera", "1", "Hmm")
    assert now["say"][0].startswith("Sorry, I didn’t catch that")
    assert phone.reply(now["call_id"], "silence")["waiting_for"] == "person"


def test_speaking_instead_of_pressing_a_key(ring, ids):
    ring("Meera", "Yes", *DETAILS, "Yes")
    assert book.visit(ids["Meera"])["status"] == "confirmed"
    ring("Neha", "Cancel it")
    assert book.visit(ids["Neha"])["status"] == "cancelled"


def test_another_appliance_goes_to_a_person(ring):
    assert ring("Meera", "1", "It is the fridge")["waiting_for"] == "person"


def test_transcript_holds_the_words_and_the_json(ring):
    now = ring("Meera", "1", *DETAILS, "Yes")
    saved = log.mongo.transcripts.find_one({"_id": now["call_id"]})
    assert saved["details"]["problem"] == "Doesn't spin"
    assert saved["details"]["preferred_slot"] == "09-11"
    assert saved["turns"][1] == {"who": "customer", "kind": "key", "text": "1"}


def test_a_booking_is_kept_when_mongodb_is_down(ring, ids, monkeypatch):
    from pymongo.errors import ServerSelectionTimeoutError

    class Down:
        def __getattr__(self, name):
            raise ServerSelectionTimeoutError("down")

        __getitem__ = __getattr__

    monkeypatch.setattr(log, "mongo", Down())
    ring("Meera", "1", *DETAILS, "Yes")
    assert book.visit(ids["Meera"])["status"] == "confirmed"


def test_a_refused_order_can_be_given_again(ring, ids):
    """Someone moves a held visit to a slot that has just filled up. The case must stay open for another try."""
    now = ring("Lakshmi", "1", "There is a burning smell from it")
    day = book.visit(ids["Lakshmi"])["day"].isoformat()
    with pytest.raises(ValueError, match="full"):
        phone.settle(now["call_id"], {"do": "move", "day": day, "slot": "11-13"})
    assert phone.view(now["call_id"])["waiting_for"] == "person"
    phone.settle(now["call_id"], {"do": "keep"})
    assert book.visit(ids["Lakshmi"])["status"] == "confirmed"
