"""CircuitMedic ASGI entry point. Run one worker with --app-dir src."""
import json
from pathlib import Path
from typing import Annotated, Literal
from uuid import UUID

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from apps.api import benchmark as reports
from apps.api.education import PREFIX, education
from circuitmedic.lab import Lab, LabError, catalog

CONTRACT = json.loads((Path(__file__).resolve().parents[2] / "contracts/openapi.json").read_text())
app = FastAPI(title="CircuitMedic", version="1.0.0")
app.openapi = lambda: CONTRACT
lab = Lab()


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Create(Input):
    mode: Literal["guided","practice"]


class Mutation(Input):
    expected_revision: int = Field(ge=0)


class Measurement(Mutation):
    measurement_id: Literal["M01","M02","M03","M04","M05","M06"]


class Diagnose(Mutation):
    action: Literal["diagnose"]
    hypothesis_id: Literal["H0","H1","H2","H3","H4"]


class Abstain(Mutation):
    action: Literal["abstain"]
    hypothesis_id: None = None


@app.exception_handler(LabError)
async def lab_error(request, exc):
    return JSONResponse({"code":exc.code, "message":exc.message}, status_code=exc.status)


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse({"code":"INVALID_REQUEST", "message":"Invalid request for this operation."},
                        status_code=422)


@app.get("/health")
def health():
    return {"status":"ok"}


app.get("/api/v1/catalog")(catalog)


@app.post("/api/v1/sessions", status_code=201)
def create(body: Create):
    return lab.create(body.mode)


@app.get("/api/v1/sessions/{id}")
def read_session(id: UUID):
    session = lab.get(id)
    with session.lock:
        return session.public


@app.post("/api/v1/sessions/{id}/measurements")
def measure(id: UUID, body: Measurement):
    return lab.get(id).measure(body.measurement_id, body.expected_revision)


@app.post("/api/v1/sessions/{id}/decision")
def decide(id: UUID, body: Annotated[Diagnose | Abstain, Field(discriminator="action")]):
    return lab.get(id).decide(body.hypothesis_id, body.expected_revision)


@app.get("/api/v1/benchmark")
def benchmark():
    return reports.primary_summary(CONTRACT["components"]["schemas"]["PolicyMetrics"]["required"])


reports.api.add_exception_handler(LabError, lab_error)
app.mount(reports.PREFIX, reports.api)


education.state.lab = lab
education.add_exception_handler(LabError, lab_error)
education.add_exception_handler(RequestValidationError, invalid)
app.mount(PREFIX, education)
