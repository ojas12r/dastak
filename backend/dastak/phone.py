"""Runs calls. A real phone line, the web page and the scripted customers all come through here."""

import atexit
from uuid import uuid4

from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.types import Command
from langsmith import trace

from . import book, log
from .graph import build

_graph = None


def graph():
    """The call graph, saved in PostgreSQL after every step, so a call survives a restart."""
    global _graph
    if _graph is None:
        book.pool.open()
        atexit.register(book.pool.close)
        saver = PostgresSaver(book.pool)
        saver.setup()
        _graph = build(saver)
    return _graph


def start(visit_id: int) -> dict:
    """Rings a customer. The call's id is also its LangGraph thread and its LangSmith thread."""
    call_id = uuid4().hex[:12]
    return _run(call_id, {"call_id": call_id, "visit": {"id": visit_id}, "turns": []})


def reply(call_id: str, kind: str, value: str | None = None) -> dict:
    """What the customer pressed or said, or "silence", or "no_answer"."""
    return _resume(call_id, "customer", {"kind": kind, "value": value})


def settle(call_id: str, order: dict) -> dict:
    """What a person on the team decided: {"do": "keep" | "move" | "release", "by": ..., "note": ...}."""
    now = _resume(call_id, "person", order)
    if now["problem"]:
        raise ValueError(now["problem"])
    return now


def _resume(call_id: str, who: str, value: dict) -> dict:
    if view(call_id)["waiting_for"] != who:
        raise ValueError(f"Call {call_id} isn't waiting for the {who}")
    return _run(call_id, Command(resume=value))


def _config(call_id: str) -> dict:
    return {
        "configurable": {"thread_id": call_id},
        "metadata": {"thread_id": call_id},
        "run_name": "phone call",
        "recursion_limit": 40,
    }


def _run(call_id: str, value) -> dict:
    """Runs the graph until it has to wait, and notes which steps it went through."""
    path = [step for update in graph().stream(value, _config(call_id), stream_mode="updates") for step in update]
    now = view(call_id)
    waits_in = {"customer": ["listen"], "person": ["ask_a_person"]}.get(now["waiting_for"], [])
    now["path"] = [step for step in path if step != "__interrupt__"] + waits_in
    log.save_transcript(call_id, transcript(call_id))
    return now


def view(call_id: str) -> dict:
    """Where a call is: what to say, and whom it waits for."""
    snapshot = graph().get_state(_config(call_id))
    if not snapshot.values:
        raise KeyError(call_id)
    waits = [i.value for task in snapshot.tasks for i in task.interrupts]
    return {
        "call_id": call_id,
        "language": snapshot.values.get("language"),
        "turns": snapshot.values["turns"],
        "waiting_for": waits[0]["waiting_for"] if waits else None,
        "say": waits[0].get("say", []) if waits else [],
        "topic": waits[0].get("topic") if waits else None,
        "problem": waits[0].get("problem") if waits else None,
    }


def transcript(call_id: str) -> dict:
    """The document that goes to MongoDB: the words, and the details as JSON."""
    call = graph().get_state(_config(call_id)).values
    visit, place = call["visit"], call.get("place") or {}
    return {
        "_id": call_id,
        "visit_id": visit["id"],
        "customer": visit["name"],
        "language": call["language"],
        "turns": call["turns"],
        "details": {
            "appliance": visit["appliance"],
            "problem": call.get("problem"),
            "landmark": call.get("landmark"),
            "preferred_day": place.get("day"),
            "preferred_slot": place.get("slot"),
        },
        "outcome": call.get("outcome"),
    }


# Scripted customers


def play(visit_id: int, script: dict) -> dict:
    """One whole call with a scripted customer, as a single LangSmith trace.

    A script gives the replies to each question in order. When it runs out, the customer says nothing.
    """
    replies = {topic: list(lines) for topic, lines in script.items() if topic != "answers"}
    name = book.visit(visit_id)["name"]
    with trace(f"call to {name}", inputs={"visit_id": visit_id}, tags=["scripted"]) as run:
        now = start(visit_id)
        steps = [now]
        while now["waiting_for"] == "customer":
            said = next(iter(replies.get(now["topic"], [])), None)
            if script.get("answers") is False:
                now = reply(now["call_id"], "no_answer")
            elif said is None:
                now = reply(now["call_id"], "silence")
            else:
                replies[now["topic"]].pop(0)
                now = reply(now["call_id"], "key" if said in set("0123456789*#") else "speech", said)
            steps.append(now)
        failed = next((r["json"]["error"] for r in readings(now["call_id"]) if "error" in r["json"]), None)
        run.end(outputs={"turns": now["turns"], "waiting_for": now["waiting_for"]}, error=failed)
    return now | {"steps": steps, "run_id": str(run.id)}


def readings(call_id: str) -> list[dict]:
    return list(log.mongo.readings.find({"call_id": call_id}, {"_id": 0}).sort("turn", 1))
