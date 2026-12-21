"""Versioned educational projections. The lab contract remains independent."""
from typing import Annotated, Literal

from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field, model_validator

from circuitmedic import engine
from circuitmedic.lab import catalog

PREFIX = "/api/education/v1"
education = FastAPI(title="CircuitMedic Education API", version="1.0.0",
                    servers=[{"url": PREFIX}], root_path_in_servers=False)
Voltage = Annotated[float, Field(ge=0, allow_inf_nan=False)]


class Projection(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)


class Measurements(Projection):
    """Nominal RMS magnitudes in volts, keyed by catalog measurement ID."""
    M01: Voltage
    M02: Voltage
    M03: Voltage
    M04: Voltage
    M05: Voltage
    M06: Voltage


class Signature(Projection):
    hypothesis_id: Literal["H0", "H1", "H2", "H3", "H4"]
    measurements: Measurements


class NominalSignatures(Projection):
    input_voltage_rms_v: float = Field(gt=0)
    nominal_signatures: list[Signature] = Field(min_length=5, max_length=5)

    @model_validator(mode="after")
    def ensure_complete(self):
        if {row.hypothesis_id for row in self.nominal_signatures} != set(engine.IDS):
            raise ValueError("Expected one row per catalog hypothesis")
        return self


@education.get("/nominal-signatures")
def nominal_signatures() -> NominalSignatures:
    """One row per hypothesis. Independent of all lab sessions."""
    vin = catalog()["input_voltage_rms_v"]
    return NominalSignatures(input_voltage_rms_v=vin, nominal_signatures=[
        Signature(hypothesis_id=h, measurements=Measurements(**{
            action.id: float(gain) * vin
            for action, gain in zip(engine.ACTIONS, row, strict=True)
        }))
        for h, row in zip(engine.IDS, engine.MEANS, strict=True)
    ])
