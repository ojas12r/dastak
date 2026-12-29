"""The web API behind the desk page. It is for one laptop: there is no sign-in."""

from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import book, log, phone
from .config import BACKEND, MODEL
from .desk import desk


@asynccontextmanager
async def ready(_: FastAPI):
    phone.graph()
    if not book.is_set_up() or not book.schedule():  # first run, or yesterday's evening
        book.reset()
        log.reset()
    yield


app = FastAPI(title="Dastak", lifespan=ready)


class NewCall(BaseModel):
    visit_id: int


class Reply(BaseModel):
    kind: Literal["key", "speech", "silence", "no_answer"]
    value: str | None = Field(None, max_length=500)


class Order(BaseModel):
    do: Literal["keep", "move", "release"]
    day: str | None = None
    slot: Literal["09-11", "11-13", "14-16", "16-18"] | None = None
    by: str = Field("The team", max_length=60)
    note: str = Field("", max_length=200)


def _call(action) -> dict:
    """Runs one step of a call and sends back the call and the desk together."""
    try:
        call = action()
    except KeyError:
        raise HTTPException(404, "There is no such call") from None
    except ValueError as error:
        raise HTTPException(409, str(error)) from None
    return {"call": call | {"readings": phone.readings(call["call_id"])}, "desk": desk()}


@app.get("/api/desk")
def get_desk() -> dict:
    return desk() | {"model": MODEL}


@app.post("/api/calls")
def start(new: NewCall) -> dict:
    visit = book.visit(new.visit_id)
    if visit is None:
        raise HTTPException(404, "There is no such visit")
    if visit["do_not_call"]:
        raise HTTPException(409, f"{visit['name']} asked us not to call again")
    if visit["status"] not in ("booked", "offered"):
        raise HTTPException(409, f"{visit['name']} has already been called")
    return _call(lambda: phone.start(new.visit_id))


@app.post("/api/calls/{call_id}/reply")
def reply(call_id: str, said: Reply) -> dict:
    return _call(lambda: phone.reply(call_id, said.kind, said.value))


@app.post("/api/calls/{call_id}/settle")
def settle(call_id: str, order: Order) -> dict:
    """A person decides about a visit that is on hold. This resumes the paused graph."""
    if order.do == "move" and not (order.day and order.slot):
        raise HTTPException(422, "Choose a day and a slot to move it to")
    return _call(lambda: phone.settle(call_id, order.model_dump()))


@app.post("/api/questions/{case_id}/answered")
def answered(case_id: str) -> dict:
    """Someone has called the customer back about a question."""
    log.settle(case_id, by="The team", how="called back")
    return {"desk": desk()}


@app.get("/api/calls/{call_id}")
def transcript(call_id: str) -> dict:
    return _call(lambda: phone.view(call_id))


@app.post("/api/reset")
def reset() -> dict:
    book.reset()
    log.reset()
    return {"desk": desk()}


site = BACKEND.parent / "frontend/dist"
if site.is_dir():
    app.mount("/", StaticFiles(directory=site, html=True), name="site")
