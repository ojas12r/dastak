"""Measures how well the model reads replies and picks FAQ entries: python -m dastak.measure [test | tune | faq]

data/reading_test.jsonl holds replies that were never used to write the prompt. reading_tune.jsonl holds the ones
that were. `want` lists only the fields that matter for a reply. Free text counts as right if it holds one of the
listed words.
"""

import json
import sys
import time
from collections import Counter

from . import faq
from .config import BACKEND, MODEL
from .reading import read


def right(field: str, want, got: dict) -> bool:
    if field == "slots_any":  # a reply such as "after 2" can fairly be read as one slot or two
        return bool(got["slots"]) and set(got["slots"]) <= set(want)
    if field in ("problem", "landmark", "question") and want:
        return any(word in (got[field] or "").lower() for word in want)
    if field == "slots":
        return sorted(got["slots"]) == sorted(want)
    return got[field] == want


def measure(name: str = "test") -> dict:
    rows = [json.loads(r) for r in (BACKEND / f"data/reading_{name}.jsonl").read_text().splitlines()]
    fields, hits, replies, all_right, wrong, seconds = Counter(), Counter(), Counter(), Counter(), [], []
    for row in rows:
        began = time.time()
        got = read(row["said"], row["asked"], row["appliance"]).model_dump()
        seconds.append(time.time() - began)
        bad = {f: {"want": w, "got": got.get(f, got["slots"])} for f, w in row["want"].items() if not right(f, w, got)}
        for f in row["want"]:
            fields[f.removesuffix("_any")] += 1
            hits[f.removesuffix("_any")] += f not in bad
        replies[row["lang"]] += 1
        all_right[row["lang"]] += not bad
        if bad:
            wrong.append({"said": row["said"], **bad})
    return {
        "model": MODEL,
        "replies": len(rows),
        "fully_right": sum(all_right.values()),
        "by_language": {k: [all_right[k], replies[k]] for k in replies},
        "by_field": {k: [hits[k], fields[k]] for k in fields},
        "median_seconds": round(sorted(seconds)[len(seconds) // 2], 1),
        "wrong": wrong,
    }


def measure_faq() -> dict:
    """Right means the right entry, or "not in here" when that is true."""
    rows = [json.loads(r) for r in (BACKEND / "data/faq_test.jsonl").read_text().splitlines()]
    result = {"model": MODEL, "answered_right": 0, "answerable": 0, "refused_right": 0, "not_in_faq": 0, "wrong": []}
    for row in rows:
        found = faq.answer(row["question"], "washing_machine", "en")
        got = found.source if found.complete else None
        answerable = row["want"] is not None
        result["answerable" if answerable else "not_in_faq"] += 1
        if got == row["want"]:
            result["answered_right" if answerable else "refused_right"] += 1
        else:
            result["wrong"].append(row | {"got": got})
    return result


if __name__ == "__main__":
    which = (sys.argv[1:] or ["test"])[0]
    print(json.dumps(measure_faq() if which == "faq" else measure(which), ensure_ascii=False, indent=1))
