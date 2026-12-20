"""Validate real public snapshots against the closed objects in OpenAPI v1."""
from uuid import UUID

import numpy as np
import pytest

from apps.api.main import CONTRACT
from circuitmedic import lab
from circuitmedic.engine import MEANS

SCHEMAS = CONTRACT["components"]["schemas"]


def check(value, schema):
    if "$ref" in schema:
        return check(value, SCHEMAS[schema["$ref"].split("/")[-1]])
    if "anyOf" in schema:
        return check(value, schema["anyOf"][int(value is None)])
    kind = schema["type"]
    if kind == "object":
        assert set(value) == set(schema["required"])
        for key, item in value.items():
            check(item, schema["properties"][key])
    elif kind == "array":
        assert isinstance(value, list)
        for item in value:
            check(item, schema["items"])
    elif kind == "string":
        assert isinstance(value, str)
        if "enum" in schema:
            assert value in schema["enum"]
        if schema.get("format") == "uuid":
            UUID(value)
    elif kind in ("integer","number"):
        assert type(value) in ((int,) if kind == "integer" else (int,float))
        assert np.isfinite(value)
        assert schema.get("minimum",-np.inf) <= value <= schema.get("maximum",np.inf)
    elif kind == "boolean":
        assert type(value) is bool
    else:
        assert kind == "null" and value is None


@pytest.mark.parametrize("i", range(5))
def test_public_projection(i):
    check(lab.catalog(), SCHEMAS["CatalogResponse"])
    s = lab.Session("practice", f"H{i}", MEANS[i])
    check(s.public, SCHEMAS["SessionState"])
    for revision, mid in enumerate(("M02","M05")):
        result = s.measure(mid, revision)
        check(result, SCHEMAS["SessionState"])
        assert result["outcome"] is None
    assert result["status"] == "ready"
    check(s.decide(None, 2), SCHEMAS["SessionState"])


def test_hidden_values_and_truth_have_no_effect_before_reveal():
    a = lab.Session("practice", "H1", MEANS[1], id="same")
    b = lab.Session("practice", "H2", MEANS[2], id="same")
    assert a.public == b.public
    assert a.measure("M02",0) == b.measure("M02",0)
    assert a.decide("H1",1)["outcome"]["is_correct"]
    assert not b.decide("H1",1)["outcome"]["is_correct"]


def test_unresolved_internal_ambiguity_and_negative_estimate():
    s = lab.Session("practice","H0",MEANS[0])
    for rev, mid in enumerate(("M04","M05","M06")):
        snapshot = s.measure(mid,rev)
    assert snapshot["status"] == "insufficient_evidence"
    assert snapshot["ambiguity_groups"] == [["H0","H2"]]
    assert snapshot["recommendation"] is None
    signed = MEANS[4].copy()
    signed[2] = -.0124
    result = lab.Session("practice","H4",signed).measure("M03",0)
    assert result["history"][0]["value_v"] == -.0124
    assert "below zero" in result["tutor"]["message"]
