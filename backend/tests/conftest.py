"""The tests use real PostgreSQL and MongoDB, in databases of their own. Only the model is replaced."""

import os

import psycopg
import pytest

ADMIN = os.getenv("TEST_POSTGRES_URL", "postgresql://postgres:postgres@localhost:5432/postgres")
os.environ["POSTGRES_URL"] = ADMIN.rsplit("/", 1)[0] + "/dastak_test"
os.environ["MONGO_DB"] = "dastak_test"
os.environ["LANGSMITH_TRACING"] = "false"

with psycopg.connect(ADMIN, autocommit=True) as db:
    if not db.execute("SELECT 1 FROM pg_database WHERE datname = 'dastak_test'").fetchone():
        db.execute("CREATE DATABASE dastak_test")

from dastak import book, faq, log, phone  # noqa: E402
from dastak.agents import detail  # noqa: E402
from dastak.reading import ModelDown, Reading  # noqa: E402

# What a model should make of each reply used in the tests.
READINGS = {
    "It doesn't spin": {"problem": "Doesn't spin"},
    "Near the metro": {"landmark": "Near the metro"},
    "Yes": {"answer": "yes"},
    "No": {"answer": "no"},
    "Actually, I will not be home": {"wants": "change"},
    "Cancel it": {"wants": "cancel"},
    "Come sometime after lunch, maybe": {"slots": ["14-16", "16-18"], "sure": False},
    "Maybe, I don't know": {"slots": ["14-16", "16-18"], "sure": False},
    "9 to 11": {"slots": ["09-11"]},
    "11 to 1": {"slots": ["11-13"]},
    "2 to 4": {"slots": ["14-16"]},
    "4 to 6": {"slots": ["16-18"]},
    "Day after tomorrow, 11 to 1": {"day": "day_after_tomorrow", "slots": ["11-13"]},
    "How much will the repair cost?": {"question": "How much will the repair cost?"},
    "It is the fridge": {"appliance": "fridge", "problem": "Not cold"},
    "It feels unsafe": {"danger": True},
    "Hmm": {},
}


@pytest.fixture(autouse=True)
def evening(monkeypatch):
    """A fresh evening for every test."""

    def read(said, asked, appliance):
        if said == "MODEL DOWN":
            raise ModelDown("timed out")
        return Reading(**READINGS[said])

    monkeypatch.setattr(detail, "read", read)
    monkeypatch.setattr(faq, "answer", lambda *_: faq.Answer("The visit charge is 299 rupees.", False, "visit-charge"))
    phone.graph()
    book.reset()
    log.reset()


@pytest.fixture
def ids():
    return {v["name"].split()[0]: v["id"] for v in book.visits()}


@pytest.fixture
def ring(ids):
    """Rings someone by first name and gives the replies in order. Digits are keys, None is silence."""

    def ring(name, *replies):
        now = phone.start(ids[name])
        for said in replies:
            kind = "silence" if said is None else "key" if said.isdigit() else "speech"
            now = phone.reply(now["call_id"], kind, said)
        return now

    return ring
