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
