"""Answers questions from the FAQ and price list, or says that the answer isn't there.

1. Retrieve: find the six entries closest to the question.
2. Choose: the model picks the one that answers it, and says whether it answers all of it.
3. Check: an entry that wasn't retrieved is thrown away, and so is a part's price that only half fits.

The agent then reads out the entry as it was written, so a price can never come from the model.
"""

import json
from dataclasses import dataclass
from functools import lru_cache
from typing import Literal

from langchain.embeddings import init_embeddings
from langchain_core.documents import Document
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.vectorstores import InMemoryVectorStore
from pydantic import BaseModel, Field

from .config import BACKEND, EMBEDDINGS
from .reading import ModelDown, ask_model

PROMPT = ChatPromptTemplate.from_messages(
    [
        (
            "system",
            """You match a customer's question to one entry in a repair company's FAQ and price list.

First choose the id of the entry that comes closest. Then say how far it answers the question:
- "fully": it gives them what they asked for
- "partly": it gives a useful part of the answer, but not all of it
- "no": nothing here answers it, and the id is "none"

Nobody can know what a repair will cost before the check-up. So for "how much will the repair cost", the visit
charge answers partly, and the price of a single part does not answer at all. Give the price of a part only if they
named that part.

Examples:
"Do you take cards?" with a payment entry: fully
"What will I have to pay in total?" with a visit charge entry: partly
"Do you repair cars?" with nothing about cars: no

Entries:
{entries}""",
        ),
        ("human", "Their appliance: {appliance}\nQuestion: {question}"),
    ]
)


class Choice(BaseModel):
    id: str = Field(description='The entry closest to answering it, or "none"')
    answers: Literal["fully", "partly", "no"]


@dataclass
class Answer:
    text: str | None  # what the FAQ does say, in the customer's language
    complete: bool  # false: a person has to call back
    source: str | None


@lru_cache
def entries() -> dict[str, dict]:
    return {e["id"]: e for e in json.loads((BACKEND / "data/faq.json").read_text())}


@lru_cache
def store() -> InMemoryVectorStore:
    """One vector for each way of asking, so Hindi, Roman Hindi and English questions all land close."""
    index = InMemoryVectorStore(init_embeddings(EMBEDDINGS))
    index.add_documents([Document(ask, metadata={"id": e["id"]}) for e in entries().values() for ask in e["ask"]])
    return index


def retrieve(question: str, count: int = 6) -> list[dict]:
    try:
        hits = store().similarity_search(question, k=count * 4)
    except Exception as error:
        raise ModelDown(f"The FAQ search failed: {type(error).__name__}") from error
    ids = list(dict.fromkeys(hit.metadata["id"] for hit in hits))[:count]
    return [entries()[i] for i in ids]


def answer(question: str, appliance: str, language: str) -> Answer:
    found = {e["id"]: e for e in retrieve(question)}
    listed = "\n".join(f"- {e['id']}: {e['en']}" for e in found.values())
    values = {"entries": listed, "question": question, "appliance": appliance.replace("_", " ")}
    choice = ask_model(PROMPT, Choice, values, "choose from the FAQ")
    part_price = choice.answers == "partly" and choice.id.startswith("price-")  # would sound like a quote
    if choice.answers == "no" or choice.id not in found or part_price:
        return Answer(text=None, complete=False, source=None)
    return Answer(text=found[choice.id][language], complete=choice.answers == "fully", source=choice.id)
