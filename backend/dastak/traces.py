"""Makes the two LangSmith traces and prints a public link for each: python -m dastak.traces

- One good call: a wrong key, an answer from the FAQ, Hindi speech, a full slot, and a booking.
- One failed call: the model can't be reached. The run is marked as an error, and the customer isn't lost,
  because the graph passes the call to a person and holds the slot.

Needs LANGSMITH_API_KEY in .env. The people are made up, so the traces hold nobody's data.
"""

import os
import sys
import time

from langchain.chat_models import init_chat_model
from langsmith import Client

from . import book, log, phone, reading
from .config import BACKEND, MODEL

GOOD = {
    "menu": ["7", "3"],
    "time": ["सुबह ग्यारह से एक के बीच आ जाइए।", "ठीक है, दो से चार बजे आ जाइए।"],
    "problem": ["मशीन से पानी लीक हो रहा है। रिपेयर पर वारंटी मिलती है क्या?"],
    "landmark": ["जामा मस्जिद के पीछे वाली गली।"],
}
FAILED = {"menu": ["1"], "problem": ["It fills with water but the drum doesn't spin."]}


def call(name: str, script: dict) -> dict:
    book.reset()
    log.reset()
    return phone.play(next(v["id"] for v in book.visits() if v["name"] == name), script)


def share(client: Client, run_id: str) -> str:
    """LangSmith saves runs in the background, so wait until this one has arrived."""
    client.flush()
    for _ in range(30):
        try:
            run = client.read_run(run_id)
            if run.end_time:
                return client.share_run(run_id, session_id=run.session_id, trace_id=run_id)
        except Exception:
            pass
        time.sleep(2)
    raise SystemExit(f"Run {run_id} did not reach LangSmith within a minute. Check the key and the region.")


def main() -> None:
    if not os.getenv("LANGSMITH_API_KEY"):
        sys.exit("Put LANGSMITH_API_KEY in .env first. A free account is enough: https://smith.langchain.com")
    os.environ["LANGSMITH_TRACING"] = "true"
    os.environ.setdefault("LANGSMITH_PROJECT", "dastak")
    phone.graph()

    good = call("Farhan Ali", GOOD)
    if good["waiting_for"]:
        sys.exit("The good call ended with a person this time. Run it again, or try a stronger MODEL.")

    working = reading.model
    reading.model = lambda: init_chat_model(f"{MODEL.split(':')[0]}:no-such-model")
    failed = call("Meera Joshi", FAILED)
    reading.model = working

    client = Client()
    links = {"Good call": share(client, good["run_id"]), "Failed call": share(client, failed["run_id"])}
    text = "# LangSmith traces\n\n" + "".join(f"- {name}: {link}\n" for name, link in links.items())
    (BACKEND.parent / "docs/traces.md").write_text(text)
    print(text)


if __name__ == "__main__":
    main()
