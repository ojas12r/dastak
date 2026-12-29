"""The whole evening as a graph: ring everyone, let the freed slots pull in people who are waiting, then report.

    pick -> call -> pick -> ... -> report

`call` runs the call graph from graph.py, with all three agents. When its decision agent frees a slot and offers
it to someone who is waiting, that person becomes the next one that `pick` finds.
"""

import json
from operator import add
from typing import Annotated, TypedDict

from langgraph.graph import END, START, StateGraph

from . import book, log, phone
from .config import BACKEND


class Evening(TypedDict, total=False):
    scripts: dict
    next: dict | None
    calls: Annotated[list[dict], add]
    report: list[str]


def pick(state: Evening) -> dict:
    return {"next": book.next_to_call()}


def call(state: Evening) -> dict:
    who = state["next"]
    done = phone.play(who["id"], state["scripts"].get(who["name"], {"answers": False}))
    return {"calls": [{"visit_id": who["id"], "name": who["name"], **done}]}


def report(state: Evening) -> dict:
    """Tomorrow's schedule in plain lines, with a standby for every slot that is on hold."""
    lines = [describe(v) for v in book.schedule()]
    return {"report": lines}


def describe(v: dict) -> str:
    standby = book.next_waiting(v["technician_id"], v["slot"]) if v["status"] == "on_hold" else None
    more = f" Standby: {standby['name']}." if standby else ""
    return f"{v['technician']}  {v['slot']}  {v['name']}  {v['appliance']}  {v['status']}  {v['reason']}{more}"


def build():
    g = StateGraph(Evening)
    for step in (pick, call, report):
        g.add_node(step.__name__, step)
    g.add_edge(START, "pick")
    g.add_conditional_edges("pick", lambda state: "call" if state["next"] else "report", ["call", "report"])
    g.add_edge("call", "pick")
    g.add_edge("report", END)
    return g.compile()


def scripts() -> dict:
    return json.loads((BACKEND / "data/evening.json").read_text())


def run(fresh: bool = True) -> dict:
    phone.graph()
    if fresh:
        book.reset()
        log.reset()
    return build().invoke({"scripts": scripts(), "calls": []}, {"recursion_limit": 200, "run_name": "evening"})


if __name__ == "__main__":
    done = run()
    for c in done["calls"]:
        print(f"\n{c['name']}")
        for t in c["turns"]:
            print(f"  {'Dastak' if t['who'] == 'agent' else 'Customer':9}{t['text'] or '(' + t['kind'] + ')'}")
    print("\nTomorrow\n  " + "\n  ".join(done["report"]))
    print("\nFor a person")
    for case in log.cases_for_a_human():
        print(f"  {'URGENT  ' if case['urgent'] else ''}{case['customer']}: {case['reason']}")
