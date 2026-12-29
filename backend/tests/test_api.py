"""The web API: one call through HTTP, and what it refuses."""

import pytest
from dastak.api import app
from fastapi.testclient import TestClient


@pytest.fixture
def web():
    return TestClient(app)


def test_a_call_and_a_settled_case(web, ids):
    now = web.post("/api/calls", json={"visit_id": ids["Lakshmi"]}).json()["call"]
    assert now["waiting_for"] == "customer"
    web.post(f"/api/calls/{now['call_id']}/reply", json={"kind": "key", "value": "1"})
    said = {"kind": "speech", "value": "There is smoke coming out"}
    after = web.post(f"/api/calls/{now['call_id']}/reply", json=said).json()
    assert after["call"]["path"] == ["listen", "read_reply", "decide", "hang_up", "ask_a_person"]
    assert after["desk"]["cases"][0]["urgent"]
    settled = web.post(f"/api/calls/{now['call_id']}/settle", json={"do": "keep"}).json()
    assert settled["desk"]["cases"][0]["settled"]


def test_what_it_refuses(web, ids):
    assert web.post("/api/calls", json={"visit_id": 999}).status_code == 404
    assert web.get("/api/calls/nothing").status_code == 404
    call = web.post("/api/calls", json={"visit_id": ids["Pooja"]}).json()["call"]["call_id"]
    assert web.post(f"/api/calls/{call}/settle", json={"do": "keep"}).status_code == 409  # nobody asked a person yet
    web.post(f"/api/calls/{call}/reply", json={"kind": "speech", "value": "Do not call me again"})
    assert web.post("/api/calls", json={"visit_id": ids["Pooja"]}).status_code == 409
    assert web.post(f"/api/calls/{call}/settle", json={"do": "move"}).status_code == 422
