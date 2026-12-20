import json
from pathlib import Path
from fastapi.openapi.models import OpenAPI


def test_frozen_contract():
    doc = json.loads((Path(__file__).parents[1] / "contracts/openapi.json").read_text())
    OpenAPI.model_validate(doc)
    schemas = doc["components"]["schemas"]
    assert len(doc["paths"]) == 7
    for name in ("from_node", "to_node"):
        assert schemas["Component"]["properties"][name]["$ref"].endswith("/CircuitNodeId")
    assert schemas["CircuitNodeId"]["enum"] == ["VIN", "A", "B", "VOUT", "GND"]
    assert schemas["NodeId"]["enum"] == ["VOUT", "A"]
    catalog = schemas["CatalogResponse"]
    assert "diagnosis_threshold" in catalog["required"]
    assert catalog["properties"]["diagnosis_threshold"]["const"] == .95

    def check_refs(value):
        if isinstance(value, dict):
            if "$ref" in value:
                assert value["$ref"].split("/")[-1] in schemas
            for item in value.values():
                check_refs(item)
        elif isinstance(value, list):
            for item in value:
                check_refs(item)
    check_refs(doc)
