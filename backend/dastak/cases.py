"""Plays the eight test cases with the real model: python -m dastak.cases [case number]

Each case starts from a fresh evening. It prints the conversation, the steps through the graph, what changed in
the databases, and the reason. All eight together also write docs/test-cases.md.
"""

import json
import sys

from . import book, log, phone
from .config import BACKEND, MODEL, tomorrow
from .lines import when


def play(case: dict) -> dict:
    book.reset()
    log.reset()
    visit_id = next(v["id"] for v in book.visits() if v["name"] == case["customer"])
    before = book.visits()
    rings = 1 if case["script"].get("answers", True) else 2  # an unanswered call is tried once more
    calls = [phone.play(visit_id, case["script"]) for _ in range(rings)]
    return {
        **case,
        "calls": [
            {
                "turns": c["turns"],
                "path": [step for s in c["steps"] for step in s["path"]],
                "responses": book.responses(c["call_id"]),
                "readings": phone.readings(c["call_id"]),
            }
            for c in calls
        ],
        "changes": changes(before, book.visits()),
        "decisions": [
            {k: d[k] for k in ("customer", "action", "reason", "sent_to_human", "urgent")} for d in log.decisions()
        ],
    }


def place(v: dict) -> str:
    if not v["day"]:
        return v["status"]
    return f"{v['status'].replace('_', ' ')}, {when(v['day'], v['slot'], 'en')} with {v['technician'].split()[0]}"


def changes(before: list[dict], after: list[dict]) -> list[dict]:
    """Every visit whose place, status or do-not-call mark is different now."""
    old = {v["id"]: v for v in before}
    rows = []
    for v in after:
        was = place(old[v["id"]]) if v["id"] in old else "on the waiting list"
        now = place(v) + (", never to be rung again" if v["do_not_call"] else "")
        if v["status"] == "on_hold" and (standby := book.next_waiting(v["technician_id"], v["slot"])):
            now += f", standby {standby['name']}"
        if was != now:
            rows.append({"customer": v["name"], "was": was, "now": now})
    return rows


def as_text(done: dict) -> str:
    """One case as Markdown, which also reads well in a terminal."""
    out = [f"## Case {done['case']}. {done['behaviour']}", "", f"**Rule.** {done['rule']}", ""]
    for n, call in enumerate(done["calls"], 1):
        if len(done["calls"]) > 1:
            out += [f"*Call {n}*", ""]
        for t in call["turns"]:
            said = {"no_answer": "*(does not pick up)*", "silence": "*(says nothing)*"}.get(t.get("kind"), t["text"])
            said = f"presses **{said}**" if t.get("kind") == "key" else said
            out.append(f"- **{'Dastak' if t['who'] == 'agent' else done['customer'].split()[0]}:** {said}")
        out += ["", f"Steps: `{' > '.join(call['path'])}`", ""]
    read = [r for call in done["calls"] for r in call["readings"]]
    if read:
        out += ["| Reply | Read by | JSON |", "|---|---|---|"]
        for r in read:
            kept = {k: v for k, v in r["json"].items() if v not in (None, [], False) and (k, v) != ("sure", True)}
            if r["json"].get("sure") is False:
                kept["sure"] = False
            out.append(f"| {r['said']} | {r['read_by']} | `{json.dumps(kept, ensure_ascii=False)}` |")
        out.append("")
    out += ["| PostgreSQL | Before | After |", "|---|---|---|"]
    out += [f"| {c['customer']} | {c['was']} | {c['now']} |" for c in done["changes"]]
    out += ["", "| Decision | About | Reason | Person? |", "|---|---|---|---|"]
    for d in done["decisions"]:
        person = "**urgent**" if d["urgent"] else "yes" if d["sent_to_human"] else ""
        out.append(f"| {d['action'].replace('_', ' ')} | {d['customer']} | {d['reason']} | {person} |")
    return "\n".join(out) + "\n"


def main() -> None:
    phone.graph()
    cases = json.loads((BACKEND / "data/cases.json").read_text())
    if len(sys.argv) > 1:
        print(as_text(play(cases[int(sys.argv[1]) - 1])))
        return
    done = []
    for case in cases:
        done.append(play(case))
        print(as_text(done[-1]))
    head = (
        "# Results for the eight test cases\n\n"
        f"Written by `python -m dastak.cases`, not by hand. Model: `{MODEL}`. Tomorrow is {tomorrow():%A %d %B %Y}.\n"
        "Every case starts from a fresh evening, and `tests/test_cases.py` checks the same rules.\n\n"
    )
    (BACKEND.parent / "docs/test-cases.md").write_text(head + "\n".join(as_text(d) for d in done))


if __name__ == "__main__":
    main()
