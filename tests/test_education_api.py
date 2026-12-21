import asyncio
from hashlib import sha256
import json
from pathlib import Path

import httpx
import numpy as np
import pytest
from pydantic import ValidationError

from apps.api.main import app, lab
from apps.api.education import NominalSignatures
from circuitmedic import engine

BASE = "/api/education/v1"
CONTRACTS = Path(__file__).parents[1] / "contracts"


def get(path):
    async def request():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                     base_url="http://test") as client:
            return await client.get(BASE + path)
    return asyncio.run(request())


def test_education_contract():
    assert sha256((CONTRACTS / "openapi.json").read_bytes()).hexdigest() == (
        "9e1f1824c14772c01dba0d53f8ec79f1bdb095b8649685480141ac87a7b70a5b")
    assert get("/openapi.json").json() == json.loads(
        (CONTRACTS / "education.openapi.json").read_text())


def test_signatures(monkeypatch):
    monkeypatch.setattr(lab, "sessions", None)
    response = get("/nominal-signatures")
    assert response.status_code == 200
    body = response.json()
    assert body == get("/nominal-signatures").json()
    assert set(body) == {"input_voltage_rms_v", "nominal_signatures"}
    assert body["input_voltage_rms_v"] == 1
    rows = body["nominal_signatures"]
    assert [r["hypothesis_id"] for r in rows] == list(engine.IDS)
    for row in rows:
        assert set(row) == {"hypothesis_id", "measurements"}
        assert list(row["measurements"]) == [m.id for m in engine.ACTIONS]
    values = np.array([list(r["measurements"].values()) for r in rows])
    assert np.array_equal(values, engine.MEANS)
    assert np.isfinite(values).all() and (values >= 0).all()
    assert np.array_equal(values[1,:3], values[2,:3])
    np.testing.assert_allclose(values[0,3:], values[2,3:], atol=1e-12, rtol=0)
    assert values[2,4] - values[1,4] > .25
    assert values[3,3] > 1
    rows[0] = rows[1]
    with pytest.raises(ValidationError):
        NominalSignatures.model_validate(body)


def options(session, revision):
    return get(f"/sessions/{session.id}/measurement-options?expected_revision={revision}")


@pytest.fixture
def registered(monkeypatch):
    from circuitmedic.lab import Session

    def register(mode="guided"):
        session = Session(mode, "H1", engine.MEANS[1])
        monkeypatch.setitem(lab.sessions, session.id, session)
        return session
    return register


@pytest.mark.parametrize("mode,actions,decision", [
    ("guided", ["M02", "M01", "M05"], "H1"),
    ("practice", ["M04", "M05", "M01", "M02"], None),
])
def test_projection_per_revision(registered, monkeypatch, mode, actions, decision):
    session = registered(mode)
    for revision in range(len(actions)+2):
        state = session.public
        with monkeypatch.context() as guard:
            for attr in ("evaluate", "gains", "posterior"):
                guard.setattr(engine, attr, lambda *a: pytest.fail("unexpected recomputation"))
            r = options(session, revision)
            assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
            assert r.content == options(session, revision).content
        body = r.json()
        assert set(body) == {"session_id", "revision", "measurement_options"}
        assert body["revision"] == state["revision"] == revision
        assert body["session_id"] == session.id
        rows = body["measurement_options"]
        assert [row["measurement_id"] for row in rows] == state["available_measurements"]
        gains = engine.gains(np.array(list(state["posterior"].values())))
        for row in rows:
            i = int(row["measurement_id"][1:])-1
            cost = engine.ACTIONS[i].cost
            assert cost <= state["budget_remaining"]
            assert row == dict(measurement_id=engine.ACTIONS[i].id, cost=cost,
                               expected_information_bits=gains[i],
                               information_per_cost=gains[i]/cost)
        if rec := state["recommendation"]:
            assert {k:v for k,v in rec.items() if k != "reason_code"} in rows
        if revision == 0 and mode == "guided":
            assert rec is None and state["available_measurements"] == ["M02"]
        if revision < len(actions):
            session.measure(actions[revision], revision)
        elif revision == len(actions):
            session.decide(decision, revision)
        else:
            assert rows == [] and state["outcome"]
            assert options(session, revision-1).status_code == 409


def test_option_errors(registered):
    from uuid import uuid4

    session = registered()
    for sid, query, status, code in [
        (uuid4(), "?expected_revision=0", 404, "SESSION_NOT_FOUND"),
        (session.id, "", 422, "INVALID_REQUEST"),
        (session.id, "?expected_revision=-1", 422, "INVALID_REQUEST"),
        (session.id, "?expected_revision=1", 409, "REVISION_CONFLICT"),
    ]:
        r = get(f"/sessions/{sid}/measurement-options{query}")
        assert r.status_code == status and r.headers["cache-control"] == "no-store"
        assert set(r.json()) == {"code", "message"} and r.json()["code"] == code


def test_overlapping_read_and_measure(registered, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event

    session = registered()
    entered, release, reading = Event(), Event(), Event()
    snapshot, read = session.snapshot, session.measurement_options

    def paused(*args):
        result = snapshot(*args)
        entered.set()
        assert release.wait(10)
        return result

    def signal(*args):
        reading.set()
        return read(*args)

    monkeypatch.setattr(session, "snapshot", paused)
    monkeypatch.setattr(session, "measurement_options", signal)
    with ThreadPoolExecutor(2) as pool:
        write = pool.submit(session.measure, "M02", 0)
        try:
            assert entered.wait(10)
            stale = pool.submit(options, session, 0)
            assert reading.wait(10)
        finally:
            release.set()
        assert write.result()["revision"] == 1
        assert stale.result().status_code == 409
    assert [row["measurement_id"] for row in options(session, 1).json()["measurement_options"]] == [
        "M01", "M03", "M05"]
