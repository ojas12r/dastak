# Dastak

Phones customers the evening before a repair visit, in Hindi or English, and builds tomorrow's schedule. *Dastak* (दस्तक) is Hindi for a knock on the door.

![A painted wall at dusk with the name Dastak, a wooden door, and a red phone ringing beside it](docs/screenshot.jpg)

**[See it live](https://dastak-mu.vercel.app)** or **[watch the demo](https://dastak-mu.vercel.app/demo/index.html)** (2 min 55 s). The live desk replays a recorded evening. To take calls yourself, run it as below.

Built in two days for Shramii's AI/ML internship assignment, by Ojas Raghav. I used AI coding tools, as the assignment allows.

**The idea:** the model only reads what people say. Plain code decides what happens, and PostgreSQL refuses what must never happen.

| What was asked for | Where it is |
|---|---|
| The three agents | [`backend/dastak/agents`](backend/dastak/agents), joined in [`graph.py`](backend/dastak/graph.py) |
| Results for the 8 test cases | [docs/test-cases.md](docs/test-cases.md), written by the program |
| Flow diagram | [docs/flow.pdf](docs/flow.pdf) |
| Integration design, one page | [docs/integration.pdf](docs/integration.pdf) |
| Two LangSmith traces | [docs/traces.md](docs/traces.md) |
| 10 training samples | [backend/data/training.jsonl](backend/data/training.jsonl) |
| Table schema and both queries | [`backend/queries`](backend/queries) |

## Run it

You need Docker, and a model key. A free [Gemini key](https://aistudio.google.com/apikey) is enough.

```bash
cp .env.example .env          # then put your key after GOOGLE_API_KEY=
docker compose up --build
```

Open <http://localhost:8000/desk.html>, choose a door, and play the customer: press keys, type, or use the microphone in Chrome.

These run beside it, in a second terminal:

```bash
docker compose exec dastak python -m dastak.cases      # the 8 test cases, or add a number for one
docker compose exec dastak python -m dastak.evening    # the whole evening, 15 calls
docker compose exec dastak python -m dastak.show       # tomorrow's schedule, one saved document, cases for a person
docker compose exec dastak python -m dastak.traces     # the two LangSmith traces
```

**No key?** It still starts. Keys and the danger rule work, and everything else goes to a person, which is what it does whenever the model is down. Or use a model on your own machine: see `.env.example`.

## How it works

```mermaid
flowchart LR
  subgraph Calling agent
    dial --> listen
    listen -- key or nothing --> menu
    menu -- wrong key --> listen
  end
  subgraph Detail agent
    listen -- speech --> read[read reply]
    menu -- 1 or 3 --> detail[ask details]
    read --> detail
    read -- a question --> answer --> detail
    detail -- next question --> listen
  end
  subgraph Decision agent
    detail --> decide
    menu -- 2, no answer --> decide
    read -- danger, stop calling --> decide
    decide -- slot just taken --> listen
    decide --> hang[hang up]
    hang --> person[ask a person]
  end
```

- **Two pauses.** The graph stops at `listen` for the customer and at `ask a person` for the team, using LangGraph's `interrupt()`. Its place is saved in PostgreSQL, so a call survives a restart. A resumed step runs again from its first line, so neither step writes anything before the pause.
- **The evening is a second graph** ([`evening.py`](backend/dastak/evening.py)): pick someone, run the call graph, repeat, report. When a call frees a slot, the decision agent offers it to the first person waiting who fits, and they are rung next.
- **What the agent says is fixed** ([`lines.py`](backend/dastak/lines.py)), in both languages. It can't promise something that nobody agreed to.
- **A new time is always read back first.** The model can mishear a time, so nothing moves until the customer has heard the day and time and said yes.
- **Every choice leaves a one-line reason**, in the schedule and in MongoDB.

Why no LLM in the decision agent? The same evening should give the same schedule every time, and someone must be able to say why. Rules do that, and the model does the part that rules can't: understanding people.

## The 8 cases

| | Customer | What Dastak does |
|---|---|---|
| 1 | Presses 7 | Saves it, says it isn't a choice, repeats the menu. After three misses, a person |
| 2 | Does not answer | Rings once more later. Then the slot is on hold, with a standby named, and a person decides |
| 3 | Presses 1, then "Actually, I will not be home" | Takes the confirmation back, finds a new time, offers the freed slot to someone waiting |
| 4 | "Come sometime after lunch, maybe" | Offers only the open times that fit. If it's still unclear, a person |
| 5 | Asks for a full slot | Says so, offers the nearest open times. The old slot stays theirs until the new one is booked |
| 6 | Burning smell | A fixed rule catches it before the model. Safety line, slot held, urgent for a person |
| 7 | "How much will the repair cost?" | Says it doesn't know and passes the question on. The visit goes ahead |
| 8 | "Do not call me again" | Stops, never rings that number again. Not a cancellation, so a person settles the visit |

## The two databases

**PostgreSQL holds what must be true.** Customers, visits, technicians, the waiting list, every reply and the schedule depend on each other. They need foreign keys, transactions and unique constraints. A schedule that is only mostly right is wrong.

**MongoDB holds what was said and why.** A transcript is one long nested document that is written once and read whole. The JSON from the model differs from reply to reply, and its shape will change when the prompt does. Nothing joins to it.

If the two disagree, PostgreSQL wins. It is written first, and a booking is never lost because a log couldn't be saved.

**The same technician can't be booked twice:**

```sql
CONSTRAINT one_visit_per_slot UNIQUE (technician_id, day, slot)
```

A move is a single `UPDATE`. If someone else took the slot a moment ago, PostgreSQL refuses it, the customer still has the old slot, and the agent offers other times. A test lets 20 people book one slot at the same moment: one gets it.

## Questions and prices (RAG)

[`faq.json`](backend/data/faq.json) holds 18 short entries in both languages. The nearest six are found with embeddings. The model picks the one that answers the question and says whether it answers all of it. The agent then reads that entry out as it was written, so a price can never come from the model. If the answer isn't there, it says so and a person calls back.

## Traces (LangSmith)

Put `LANGSMITH_API_KEY` in `.env` and run `python -m dastak.traces`. It makes one good call and one failed call, shares both, and writes the links to `docs/traces.md`. The [Traces workflow](.github/workflows/traces.yml) does the same on GitHub, with an open model. In the failed one the model can't be reached: the run is marked as an error, and the customer still ends up with a person and keeps the slot. A `GraphInterrupt` on `listen` isn't a failure. It is the graph waiting for a reply.

## Does it work?

Measured with Gemma 4 E2B, a small open model, on two processor cores. The replies and questions were not used to write the prompts. [Full results](docs/measured).

| | Result |
|---|---|
| Replies read fully right | 51 of 56. English 23 of 25, Hindi 17 of 18, Roman Hindi 11 of 13 |
| FAQ questions handled right | 23 of 24. All 16 that it can answer, and 7 of 8 that it can't |
| Tests | 89 for the backend, 3 for the website |

The first run on those replies got 47. The misses were times and days, so I added a rule that reads exact hours and day names itself. That means the 51 is a little flattering: the rule was written after seeing the misses.

`python -m dastak.measure` measures it again, with any model.

## Limits

- **Danger.** The model alone missed both unusual descriptions of danger in the test. The fixed rule covers them now, but it only knows the words it was given.
- **Time.** It understands four fixed slots, up to a week ahead. "At half past three" is not booked exactly.
- **Voice.** Calls are simulated with text, keys and the browser's speech. There is no phone line. [The integration design](docs/integration.pdf) shows where one goes.
- **Security.** The desk has no sign-in. It listens only on your own computer.
- **Language.** It reads Hindi and English. Roman Hindi is the weakest.
- The people, prices and numbers are made up. No Indian mobile number starts with 0, so nobody can be rung by mistake.

## Tests

```bash
docker compose up -d postgres mongo
cd backend && pip install -r requirements-dev.txt && python -m pytest
cd frontend && npm ci && npm test
```

They use real databases of their own. Only the model is replaced.

## Where things are

```
backend/dastak/graph.py          one call as a graph        evening.py   the evening as a graph
backend/dastak/agents/           calling, detail, decision
backend/dastak/reading.py        the model and its JSON     rules.py     what is never left to it
backend/dastak/times.py          from "after lunch" to an open slot
backend/dastak/faq.py            questions and prices       lines.py     every word it says
backend/dastak/book.py           PostgreSQL                 log.py       MongoDB
backend/dastak/phone.py          starts, answers and settles calls
backend/data/                    the evening, the FAQ, the cases, the training samples
frontend/                        the front page and the desk
```

The front page is a building made of doors that is also the schedule: a floor for each technician, a column for each time. It replays a real evening from `frontend/src/data/evening.json`, which `python -m dastak.record` writes. The voice on it is computer-made (Kokoro, Apache 2.0), speaking the agent's own lines.
