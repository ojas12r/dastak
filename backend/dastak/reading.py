"""Turns what a customer said, in Hindi, English or both, into JSON. This is the model's whole job.

The model says what it heard. It doesn't decide what happens next.
"""

import warnings
from functools import lru_cache
from typing import Literal

from langchain.chat_models import init_chat_model
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.rate_limiters import InMemoryRateLimiter
from pydantic import BaseModel, Field

from . import rules
from .config import MODEL, MODEL_PER_MINUTE

Slot = Literal["09-11", "11-13", "14-16", "16-18"]
Appliance = Literal["geyser", "fridge", "washing_machine", "microwave", "water_purifier"]
Day = Literal[
    "tomorrow", "day_after_tomorrow", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"
]


class Reading(BaseModel):
    """What one reply says. Leave a field null when the customer did not say it."""

    answer: Literal["yes", "no"] | None = Field(None, description="Did they agree to what was just asked?")
    wants: Literal["change", "cancel", "stop_calls"] | None = Field(
        None, description="change: another time, or they will not be home. cancel: no visit at all"
    )
    appliance: Appliance | None = Field(None, description="Only if they name an appliance")
    problem: str | None = Field(None, description="What is wrong with the appliance, in short plain English")
    landmark: str | None = Field(None, description="What to look for near the house, in English letters")
    day: Day | None = Field(None, description="Only if they name a day")
    slots: list[Slot] = Field(default_factory=list, description="Every visiting time that fits what they said")
    sure: bool = Field(True, description="false if they sound unsure, or named no exact time")
    question: str | None = Field(None, description="A question they asked us, in English")
    danger: bool = Field(False, description="Burning smell, smoke, sparks, fire, electric shock or gas")


PROMPT = ChatPromptTemplate.from_messages(
    [
        (
            "system",
            """You read replies that customers give on the phone to a home appliance repair service in India.
Fill in only what this reply says. Never guess and never add advice.

answer: "yes" if they agree to what we just asked ("fine", "that works", "haan", "theek hai", "chalega"), "no" if
they refuse. Null if we asked for a detail, not for their agreement.

wants is about the visit, not the appliance. Most replies don't mention it, and then it is null.
- "change": they need another time, or won't be home. "I will not be home", "kal main bahar hoon".
- "cancel": they want no visit at all. "Cancel it", "rehne do", "no need".

slots lists every visiting time that fits their words, and stays empty if they name no time:
- 09-11 and 11-13 for "morning"
- both 14-16 and 16-18 for "afternoon", "after lunch" or "after 2", because lunch is from 1 to 2
- 16-18 for "evening"
- just one for an exact time, such as 14-16 for "2 to 4"
sure is false for "maybe", "sometime", "any time", "not sure", "shayad" or "kabhi bhi".

day: "kal" is tomorrow and "parso" is the day after tomorrow.
question: if any part of the reply asks us something, put that part here in English, even after other details.

Examples:
Asked "What is wrong with your fridge?", reply "Bilkul thanda nahi kar raha":
{{"answer":null,"wants":null,"appliance":null,"problem":"Does not cool at all","landmark":null,"day":null,"slots":[],"sure":true,"question":null,"danger":false}}
Asked "What is wrong with your geyser?", reply "बहुत देर लगती है गरम होने में, और बिल मिलेगा क्या?":
{{"answer":null,"wants":null,"appliance":null,"problem":"Takes very long to heat","landmark":null,"day":null,"slots":[],"sure":true,"question":"Will I get a bill?","danger":false}}
Asked "You are booked from 9 to 11. Does that suit you?", reply "No, any time in the evening, what do you charge for a visit?":
{{"answer":"no","wants":"change","appliance":null,"problem":null,"landmark":null,"day":null,"slots":["16-18"],"sure":true,"question":"What do you charge for a visit?","danger":false}}
Asked "Which day and time would suit you?", reply "Maybe after lunch, whenever he is free":
{{"answer":null,"wants":null,"appliance":null,"problem":null,"landmark":null,"day":null,"slots":["14-16","16-18"],"sure":false,"question":null,"danger":false}}
Asked "What should the technician look for near your house?", reply "बैंक के सामने, हरा गेट":
{{"answer":null,"wants":null,"appliance":null,"problem":null,"landmark":"Opposite the bank, green gate","day":null,"slots":[],"sure":true,"question":null,"danger":false}}""",
        ),
        ("human", 'Their appliance: {appliance}\nWe asked: "{asked}"\nThey replied: "{said}"'),
    ]
)


# Newer Gemini models choose their own temperature and warn about ours on every call.
warnings.filterwarnings("ignore", message=".*fixed sampling defaults.*")


class ModelDown(Exception):
    """The model gave no usable answer, twice."""


@lru_cache
def model():
    if MODEL.startswith("ollama:"):  # a local model: no time limit, no thinking out loud
        return init_chat_model(MODEL, temperature=0, reasoning=False, keep_alive="60m")
    pace = InMemoryRateLimiter(requests_per_second=MODEL_PER_MINUTE / 60, max_bucket_size=6)
    return init_chat_model(MODEL, temperature=0, timeout=20, rate_limiter=pace)


def ask_model(prompt: ChatPromptTemplate, schema: type[BaseModel], values: dict, name: str) -> BaseModel:
    """One structured model call, tried twice. Used for reading replies and for the FAQ."""
    try:
        chain = prompt | model().with_structured_output(schema, method="json_schema")
        found = chain.with_retry(stop_after_attempt=2).with_config(run_name=name).invoke(values)
    except Exception as error:
        raise ModelDown(f"{type(error).__name__}: {error}"[:300]) from error
    if found is None:
        raise ModelDown("The model returned nothing")
    return found


def read(said: str, asked: str, appliance: str) -> Reading:
    values = {"said": said, "asked": asked, "appliance": appliance.replace("_", " ")}
    return correct(ask_model(PROMPT, Reading, values, "read the reply"), said)


def correct(reading: Reading, said: str) -> Reading:
    """Hours and days that were said outright beat the model. A day that nobody said is dropped."""
    slot = rules.exact_slot(said)
    changes = {"day": rules.exact_day(said)} | ({"slots": [slot], "sure": True} if slot else {})
    return reading.model_copy(update=changes)
