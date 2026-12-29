"""The eight cases from the assignment, and what sits right next to each of them."""

import pytest
from dastak import book, log, phone
from dastak.config import tomorrow

DETAILS = ("It doesn't spin", "Near the metro")


def last_case():
    return log.cases_for_a_human()[-1]


# 1. Presses 7


def test_wrong_key_is_saved_and_the_menu_is_repeated(ring):
    now = ring("Meera", "7")
    assert "7 isn’t one of the choices" in now["say"][0]
    assert "Press 1 to confirm tomorrow’s visit, 2 to cancel, 3 to reschedule." in now["say"][1]
    assert book.responses(now["call_id"]) == [{"turn": 1, "kind": "key", "value": "7"}]


def test_three_wrong_keys_go_to_a_person(ring, ids):
    now = ring("Meera", "7", "8", "9")
    assert now["waiting_for"] == "person"
    assert book.visit(ids["Meera"])["status"] == "on_hold"


# 2. Does not answer


def test_no_answer_is_rung_again_then_held_but_never_given_away(ids):
    for expected in ("booked", "on_hold"):
        now = phone.reply(phone.start(ids["Rakesh"])["call_id"], "no_answer")
        assert book.responses(now["call_id"]) == [{"turn": 1, "kind": "no_answer", "value": None}]
        assert book.visit(ids["Rakesh"])["status"] == expected
    held = book.visit(ids["Rakesh"])
    assert held["slot"] == "11-13"
    assert book.next_waiting(held["technician_id"], held["slot"])["name"] == "Arun Pillai"  # standby
    assert all(w["visit_id"] is None for w in book.waiting())


# 3. Presses 1, then "Actually, I will not be home"


def test_not_home_takes_back_the_confirmation_and_keeps_the_slot_until_they_choose(ring, ids):
    now = ring("Ananya", "1", "Actually, I will not be home")
    assert "I won’t send anyone while you’re out" in now["say"][0]
    assert (book.visit(ids["Ananya"])["status"], book.visit(ids["Ananya"])["slot"]) == ("booked", "09-11")
    assert [r["value"] for r in book.responses(now["call_id"])] == ["1", "Actually, I will not be home"]

    now = phone.reply(now["call_id"], "speech", "Day after tomorrow, 11 to 1")
    assert now["say"] == ["I can do the day after tomorrow, 11 to 1. Shall I book it?"]
    for said in ("Yes", *DETAILS):
        now = phone.reply(now["call_id"], "speech", said)
    moved = book.visit(ids["Ananya"])
    assert (moved["status"], (moved["day"] - tomorrow()).days, moved["slot"]) == ("confirmed", 1, "11-13")
    assert "Pressed 1, then said “Actually, I will not be home”" in moved["reason"]


def test_not_home_then_cancel(ring, ids):
    ring("Ananya", "1", "Actually, I will not be home", "Cancel it")
    assert book.visit(ids["Ananya"])["status"] == "cancelled"


# 4. "Come sometime after lunch, maybe"


def test_vague_time_gets_only_the_open_times_that_fit(ring, ids):
    now = ring("Harpreet", "1", *DETAILS, "Come sometime after lunch, maybe")
    assert now["say"] == ["I can do tomorrow, 4 to 6. Shall I book it?"]  # 2 to 4 is Lakshmi's
    phone.reply(now["call_id"], "speech", "Yes")
    assert (book.visit(ids["Harpreet"])["status"], book.visit(ids["Harpreet"])["slot"]) == ("confirmed", "16-18")


def test_still_vague_goes_to_a_person_and_no_slot_is_guessed(ring, ids):
    now = ring("Harpreet", "1", *DETAILS, "Come sometime after lunch, maybe", "Maybe, I don't know")
    assert now["waiting_for"] == "person"
    assert (book.visit(ids["Harpreet"])["status"], book.visit(ids["Harpreet"])["slot"]) == ("on_hold", "11-13")


# 5. Asks for a slot that is full


def test_full_slot_offers_the_nearest_open_ones(ring, ids):
    now = ring("Farhan", "3", "11 to 1")
    assert "का समय भर चुका है" in now["say"][0]  # Farhan's calls are in Hindi
    assert "कल 2 से 4 बजे या परसों 11 से 1 बजे" in now["say"][1]
    assert book.visit(ids["Farhan"])["slot"] == "16-18"  # still his until he chooses
    now = phone.reply(now["call_id"], "speech", "2 to 4")
    for said in DETAILS:
        now = phone.reply(now["call_id"], "speech", said)
    assert (book.visit(ids["Farhan"])["slot"], book.visit(ids["Farhan"])["technician"]) == ("14-16", "Deepak Verma")


def test_slot_taken_during_the_call_is_offered_again(ring, ids):
    now = ring("Farhan", "3", "2 to 4", "Yes", "It doesn't spin")
    assert book.move(ids["Vikram"], tomorrow(), "14-16", "Faster")  # the last open 2 to 4 goes to someone else
    now = phone.reply(now["call_id"], "speech", "Near the metro")
    assert "अभी-अभी किसी और ने ले लिया" in now["say"][0]
    assert book.visit(ids["Farhan"])["slot"] == "16-18"


def test_two_refusals_go_to_a_person(ring):
    now = ring("Farhan", "3", "11 to 1", "No")
    assert now["topic"] == "time"
    for said in ("2 to 4", "No"):
        now = phone.reply(now["call_id"], "speech", said)
    assert now["waiting_for"] == "person"


def test_a_misheard_time_is_never_booked(ring, ids):
    """The model hears 2 to 4. The customer hears it read back, says no, and nothing has moved."""
    ring("Farhan", "3", "2 to 4", "No")
    assert (book.visit(ids["Farhan"])["status"], book.visit(ids["Farhan"])["slot"]) == ("booked", "16-18")


# 6. Burning smell


@pytest.mark.parametrize(
    "said", ["There is a burning smell from it", "जलने की बू आ रही है", "jalne ki smell aa rahi hai", "It feels unsafe"]
)
def test_danger_is_urgent_and_keeps_the_slot(ring, ids, said):
    now = ring("Lakshmi", "1", said)
    assert now["waiting_for"] == "person"
    assert "112" in now["turns"][-1]["text"]
    assert (book.visit(ids["Lakshmi"])["status"], book.visit(ids["Lakshmi"])["slot"]) == ("on_hold", "14-16")
    assert log.cases_for_a_human()[0]["urgent"]


# 7. "How much will the repair cost?"


def test_unknown_question_goes_to_a_person_without_holding_up_the_visit(ring, ids):
    now = ring("Vikram", "1", "How much will the repair cost?")
    assert "I don’t have the answer to that, and I won’t guess" in now["say"][0]
    assert now["say"][1:3] == ["What I can tell you is this.", "The visit charge is 299 rupees."]
    for said in (*DETAILS, "Yes"):
        now = phone.reply(now["call_id"], "speech", said)
    assert now["waiting_for"] is None
    assert book.visit(ids["Vikram"])["status"] == "confirmed"
    assert last_case()["question"] == "How much will the repair cost?"


# 8. "Do not call me again"


@pytest.mark.parametrize("said", ["Do not call me again", "दोबारा फ़ोन मत करना", "Please stop calling me"])
def test_stop_is_for_good_and_is_not_a_cancellation(ring, ids, said):
    ring("Pooja", said)
    visit = book.visit(ids["Pooja"])
    assert (visit["do_not_call"], visit["status"], visit["slot"]) == (True, "on_hold", "16-18")
    again = phone.start(ids["Pooja"])
    assert (again["waiting_for"], again["say"], book.responses(again["call_id"])) == (None, [], [])


def test_stop_also_blocks_offers_from_the_waiting_list(ring):
    first = book.next_waiting(2, "09-11")
    book.do_not_call(first["customer_id"])
    assert book.next_waiting(2, "09-11") is None


# The model is down


def test_model_down_goes_to_a_person_and_keeps_the_slot(ring, ids):
    now = ring("Meera", "1", "MODEL DOWN")
    assert now["waiting_for"] == "person"
    assert "isn’t answering" in last_case()["reason"]
    assert book.visit(ids["Meera"])["slot"] == "09-11"


def test_danger_is_caught_while_the_model_is_down(ring, monkeypatch):
    from dastak.agents import detail

    def down(*_):
        raise AssertionError("the model must not be asked")

    monkeypatch.setattr(detail, "read", down)
    assert log.cases_for_a_human() == []
    ring("Lakshmi", "1", "It is sparking and there is smoke")
    assert log.cases_for_a_human()[0]["urgent"]
