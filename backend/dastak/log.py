"""MongoDB: what was said, what the model made of it, and why each choice was made.

A booking must never be lost because a log couldn't be written, so a failed write is reported and skipped.
"""

import logging
from datetime import UTC, datetime

from bson import ObjectId
from pymongo import MongoClient
from pymongo.errors import PyMongoError

from .config import MONGO_DB, MONGO_URL

mongo = MongoClient(MONGO_URL, serverSelectionTimeoutMS=3000)[MONGO_DB]


def _write(what: str, action) -> None:
    try:
        action()
    except PyMongoError as error:
        logging.error("Could not save the %s: %s", what, error)


def reset() -> None:
    for name in ("transcripts", "readings", "decisions"):
        mongo[name].delete_many({})


def save_transcript(call_id: str, document: dict) -> None:
    """One document per call, replaced as the call goes on."""
    _write("transcript", lambda: mongo.transcripts.replace_one({"_id": call_id}, document, upsert=True))


def save_reading(call_id: str, turn: int, said: str, read_by: str, reading: dict) -> None:
    document = {"call_id": call_id, "turn": turn, "said": said, "read_by": read_by, "json": reading}
    _write("reading", lambda: mongo.readings.replace_one({"call_id": call_id, "turn": turn}, document, upsert=True))


def save_decision(visit: dict, action: str, reason: str, *, call_id=None, human=False, urgent=False, question=None):
    """One line about one choice. `human` marks the cases that a person has to settle."""
    document = {
        "call_id": call_id,
        "visit_id": visit["id"],
        "customer": visit["name"],
        "action": action,
        "reason": reason,
        "sent_to_human": human,
        "urgent": urgent,
        "settled": not human,
        "at": datetime.now(UTC),
    }
    if question:
        document["question"] = question
    _write("decision", lambda: mongo.decisions.insert_one(document))


def settle(case_id: str | None = None, *, call_id: str | None = None, by: str, how: str) -> None:
    """Marks a case as settled by a person."""
    which = {"_id": ObjectId(case_id)} if case_id else {"call_id": call_id, "question": None, "settled": False}
    _write("settlement", lambda: mongo.decisions.update_many(which, {"$set": {"settled": True, "by": by, "how": how}}))


def cases_for_a_human(open_only: bool = False) -> list[dict]:
    """The query that the assignment asks for. The same one is in queries/sent_to_a_human.js."""
    query = {"sent_to_human": True} | ({"settled": False} if open_only else {})
    return list(mongo.decisions.find(query).sort([("urgent", -1), ("at", 1)]))


def decisions(**query) -> list[dict]:
    return list(mongo.decisions.find(query).sort("_id", 1))
