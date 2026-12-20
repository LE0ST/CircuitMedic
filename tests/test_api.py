"""HTTP-level P0 tests with real ASGI dispatch and no external server."""
import asyncio
import json
from pathlib import Path
from uuid import uuid4

import httpx
import pytest

from apps.api.main import app

ROOT = "/api/v1/sessions"
SPEC = json.loads((Path(__file__).parents[1] / "contracts/openapi.json").read_text())


async def request(method, url, **kwargs):
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                 base_url="http://test") as client:
        return await client.request(method, url, **kwargs)


def get(url):
    return asyncio.run(request("GET", url))


def post(url, **data):
    return asyncio.run(request("POST", url, json=data))


def create(mode="practice"):
    r = post(ROOT, mode=mode)
    assert r.status_code == 201
    state = r.json()
    return ROOT + "/" + state["session_id"], state


def error(r, code, status=409):
    assert r.status_code == status
    assert set(r.json()) == {"code", "message"}
    assert r.json()["code"] == code


def measure(url, mid, revision):
    return post(url+"/measurements", measurement_id=mid, expected_revision=revision)


def test_frozen_openapi_and_catalog():
    assert get("/openapi.json").json() == SPEC
    assert get("/health").json() == {"status":"ok"}
    cat = get("/api/v1/catalog").json()
    assert cat["diagnosis_threshold"] == .95
    assert [(c["from_node"],c["to_node"]) for c in cat["components"]] == [
        ("VIN","A"),("A","B"),("A","VOUT"),("B","GND")]
    assert [a["cost"] for a in cat["measurements"]] == [1,1,1,2,2,2]
    error(get("/api/v1/benchmark"), "BENCHMARK_UNAVAILABLE", 503)


def test_guided_flow():
    url, initial = create("guided")
    assert initial["available_measurements"] == ["M02"]
    assert initial["recommendation"] is None
    error(measure(url,"M05",0), "MEASUREMENT_NOT_AVAILABLE")
    for i, mid in enumerate(("M02","M03")):
        state = measure(url,mid,i).json()
        assert state["revision"] == i+1 and state["status"] == "ambiguous"
        assert state["posterior"]["H1"] == state["posterior"]["H2"] == .5
        assert state["ambiguity_groups"] == [["H1","H2"]]
        assert state["recommendation"]["measurement_id"] == "M05"
        assert state["outcome"] is None
    state = measure(url,"M05",2).json()
    assert state["budget_remaining"] == 2 and state["status"] == "ready"
    selected = max(state["posterior"], key=state["posterior"].get)
    end = post(url+"/decision", action="diagnose", hypothesis_id=selected,
               expected_revision=3).json()
    assert end["status"] == "diagnosed" and end["outcome"]["evidence_sufficient"]
    assert end["revision"] == 4 and end["available_measurements"] == []
    assert get(url).json() == end
    error(measure(url,"M01",4), "SESSION_FINISHED")
    error(post(url+"/decision",action="abstain",expected_revision=4),"SESSION_FINISHED")


def test_early_diagnosis_and_abstention():
    url, _ = create()
    r = post(url+"/decision",action="diagnose",hypothesis_id="H0",expected_revision=0)
    assert not r.json()["outcome"]["evidence_sufficient"]
    url, _ = create()
    r = post(url+"/decision", action="abstain", expected_revision=0)
    assert r.json()["status"] == "abstained"
    assert r.json()["outcome"]["is_correct"] is None


def test_isolation_budget_and_duplicates():
    a, _ = create()
    b, before = create()
    assert a != b
    assert measure(a, "M04", 0).status_code == 200
    error(measure(a,"M04",1),"MEASUREMENT_ALREADY_USED")
    error(measure(a,"M05",0),"REVISION_CONFLICT")
    assert measure(a,"M05",1).status_code == 200
    assert measure(a,"M01",2).status_code == 200
    error(measure(a,"M06",3),"INSUFFICIENT_BUDGET")
    assert get(b).json() == before
    assert get(a).json()["revision"] == 3


@pytest.mark.parametrize("data", [
    {"mode":"guided","seed":123}, {"mode":"practice","true_hypothesis_id":"H2"},
    {"mode":"invalid"}, {}])
def test_invalid_inputs(data):
    error(post(ROOT, **data),"INVALID_REQUEST",422)
    error(get(ROOT+"/bad"),"INVALID_REQUEST",422)
    error(get(ROOT+"/"+str(uuid4())),"SESSION_NOT_FOUND",404)


def test_strict_mutation_inputs():
    url, before = create()
    for rev in (False,-1,0.5,"0"):
        error(measure(url,"M02",rev),"INVALID_REQUEST",422)
    for fields in (dict(action="diagnose"),dict(action="abstain",hypothesis_id="H2")):
        error(post(url+"/decision",expected_revision=0,**fields),"INVALID_REQUEST",422)
    assert get(url).json() == before


def test_atomic_revision():
    url, _ = create()

    async def race():
        return await asyncio.gather(*(request("POST",url+"/measurements",
            json={"measurement_id":"M01","expected_revision":0}) for _ in range(8)))

    responses = asyncio.run(race())
    assert sorted(r.status_code for r in responses) == [200]+[409]*7
    s = get(url).json()
    assert s["revision"] == len(s["history"]) == 1 and s["budget_remaining"] == 5
