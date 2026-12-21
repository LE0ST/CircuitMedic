"""In-memory lab. Only explicit public snapshots cross the HTTP boundary."""
from dataclasses import asdict, astuple, dataclass, field
from threading import Lock
from uuid import uuid4

import numpy as np

from . import engine as e
from .physics import NOMINAL

LABELS = dict(zip(e.IDS, ("Healthy", "R1 doubled", "R2 doubled", "C1 doubled", "C2 doubled")))
WIRING = (("R1","VIN","A"), ("R2","A","B"), ("C1","A","VOUT"), ("C2","B","GND"))
INDEX = {m.id: i for i, m in enumerate(e.ACTIONS)}


def catalog():
    return dict(
        circuit_name="Unity-gain Sallen-Key low-pass filter",
        components=[dict(id=name, from_node=start, to_node=end, nominal_value=value,
                         unit="ohm" if name.startswith("R") else "F")
                    for (name,start,end),value in zip(WIRING,astuple(NOMINAL))],
        hypotheses=[dict(id=k,label=v) for k,v in LABELS.items()],
        measurements=[asdict(m) for m in e.ACTIONS], input_voltage_rms_v=1.,
        natural_frequency_hz=NOMINAL.natural_hz, cutoff_frequency_hz=NOMINAL.half_power_hz,
        quality_factor=NOMINAL.q, budget_initial=e.BUDGET, noise_sigma_v=e.SIGMA,
        diagnosis_threshold=e.THRESHOLD)


class LabError(Exception):
    def __init__(self, code, message, status=409):
        self.code, self.message, self.status = code, message, status


def simulate(guided):
    rng = np.random.default_rng()
    truth = str(rng.choice(e.IDS[1:3] if guided else e.IDS))
    offsets = np.zeros(4) if guided else rng.uniform(-.05,.05,4)
    return truth, e.episode(truth, offsets, rng.standard_normal(6))


def allowed(guided, used, feasible):
    if not guided:
        return feasible
    if not used:
        return (1,)
    if 4 in used:
        return ()
    return (0,2,4) if len(used) == 1 else (4,)


def measurement_option(state, i):
    cost, bits = state.costs[i], state.information[i]
    return dict(measurement_id=e.ACTIONS[i].id, cost=cost,
                expected_information_bits=bits, information_per_cost=bits/cost)


def recommendation(state, candidates):
    if state.stop or not candidates:
        return None
    i = min(candidates, key=lambda j: (-state.information[j]/state.costs[j],state.costs[j],j))
    reason = "MAX_INFORMATION_PER_COST"
    if state.groups == (("H1","H2"),) and i >= 3:
        reason = "RESOLVE_R1_R2"
    if state.groups == (("H0","H2"),) and i < 3:
        reason = "RESOLVE_H0_H2"
    return dict(**measurement_option(state, i), reason_code=reason)


def tutor(status, groups, guided, history, rec, outcome, top):
    if outcome:
        title, message = "Case review", outcome["explanation"]
    elif guided and not history:
        title = "Start at the output"
        message = "Only R1 or R2 has doubled. Both start equally likely. Measure M02 at the natural frequency."
    elif status == "ready":
        title = "Evidence supports a decision"
        message = f"{top} reaches the {e.THRESHOLD:.0%} threshold under the nominal model. This is not a guarantee."
    elif status == "insufficient_evidence":
        title = "Consider abstaining"
        message = "No remaining affordable test provides enough expected information for another step."
    elif groups:
        title = "Two explanations remain tied"
        message = ("Swapping R1 and R2 leaves the output unchanged. Node A depends directly on R2."
                   if groups[0] == ("H1","H2") else
                   "With equal nominal capacitors, H0 and H2 give identical readings at A. Probe VOUT. Tolerances can break this equality.")
    else:
        title = "Choose a measurement"
        message = "Compare the expected reduction in uncertainty with the cost of each test."
    if rec:
        message += (f" Try {rec['measurement_id']} for an expected "
                    f"{rec['expected_information_bits']:.3g} bits at a cost of {rec['cost']}.")
    if history and history[-1]["value_v"] < 0:
        message += " Noisy estimate below zero. This is a limitation of the simulated measurement model."
    return dict(reason_code=status.upper(), title=title, message=message)


@dataclass
class Session:
    mode: str
    truth: str = field(repr=False)
    readings: np.ndarray = field(repr=False)
    id: str = field(default_factory=lambda: str(uuid4()))
    used: tuple = ()
    lock: Lock = field(default_factory=Lock, repr=False)
    public: dict = field(init=False, repr=False)

    _options: list = field(init=False, repr=False)

    def measurement_options(self, revision):
        with self.lock:
            if self.public["revision"] != revision:
                raise LabError("REVISION_CONFLICT", "Refresh the session before trying again.")
            return dict(session_id=self.id, revision=revision, measurement_options=self._options)

    def __post_init__(self):
        self.public, self._options = self.snapshot(())

    def snapshot(self, used, outcome=None):
        guided = self.mode == "guided"
        p = e.posterior(e.prior(guided), [(i,self.readings[i]) for i in used])
        state = e.evaluate(p, used)
        choices = allowed(guided, used, state.feasible)
        top = e.IDS[int(np.argmax(p))]
        if outcome:
            status = "abstained" if outcome["selected_hypothesis_id"] is None else "diagnosed"
            choices = ()
        elif state.stop == "diagnose":
            status = "ready"
        elif not choices or (state.stop == "abstain" and not (guided and not used)):
            status = "insufficient_evidence"
        else:
            status = "ambiguous" if state.groups else "collecting"
        rec = None if (guided and not used) or outcome else recommendation(state, choices)
        history = []
        for step,i in enumerate(used,1):
            m = e.ACTIONS[i]
            history.append(dict(step=step, measurement_id=m.id, node=m.node,
                                frequency_hz=m.frequency_hz, cost=m.cost, value_v=float(self.readings[i])))
        public = dict(session_id=self.id, revision=len(used)+int(outcome is not None),
                    mode=self.mode, status=status, budget_initial=e.BUDGET,
                    budget_remaining=e.BUDGET-sum(m["cost"] for m in history),
                    posterior=dict(zip(e.IDS,p.tolist())), entropy_bits=e.entropy(p),
                    history=history, available_measurements=[e.ACTIONS[i].id for i in choices],
                    recommendation=rec, ambiguity_groups=[list(g) for g in state.groups],
                    tutor=tutor(status,state.groups,guided,history,rec,outcome,top), outcome=outcome)
        return public, [measurement_option(state, i) for i in choices]

    def check(self, revision):
        if self.public["outcome"]:
            raise LabError("SESSION_FINISHED", "Start a new session to continue.")
        if self.public["revision"] != revision:
            raise LabError("REVISION_CONFLICT", "Refresh the session before trying again.")

    def measure(self, mid, revision):
        with self.lock:
            self.check(revision)
            i = INDEX[mid]
            if i in self.used:
                raise LabError("MEASUREMENT_ALREADY_USED", "This measurement was already taken.")
            if e.ACTIONS[i].cost > self.public["budget_remaining"]:
                raise LabError("INSUFFICIENT_BUDGET", "This measurement exceeds the remaining budget.")
            if mid not in self.public["available_measurements"]:
                raise LabError("MEASUREMENT_NOT_AVAILABLE", "Choose a measurement available in this step.")
            used = (*self.used, i)
            self.public, self._options = self.snapshot(used)
            self.used = used
            return self.public

    def decide(self, selected, revision):
        with self.lock:
            self.check(revision)
            ready = self.public["status"] == "ready"
            top = max(self.public["posterior"], key=self.public["posterior"].get)
            correct = None if selected is None else selected == self.truth
            text = ("You abstained." if selected is None else
                    "Correct diagnosis." if correct else "Incorrect diagnosis.")
            text += f" The simulated case was {self.truth} ({LABELS[self.truth]})."
            text += (f" The model supported {top}." if ready else
                     " The evidence did not support a unique diagnosis at the required confidence.")
            if self.public["ambiguity_groups"]:
                text += (" Output alone cannot separate R1 and R2." if
                         self.public["ambiguity_groups"][0] == ["H1","H2"] else
                         " Node A alone cannot separate H0 and H2 in the nominal model.")
            outcome = dict(true_hypothesis_id=self.truth, selected_hypothesis_id=selected,
                           is_correct=correct, evidence_sufficient=ready, explanation=text)
            self.public, self._options = self.snapshot(self.used, outcome)
            return self.public


class Lab:
    def __init__(self):
        self.sessions = {}
        self.lock = Lock()

    def create(self, mode):
        session = Session(mode, *simulate(mode == "guided"))
        with self.lock:
            self.sessions[session.id] = session
        return session.public

    def get(self, session_id):
        with self.lock:
            session = self.sessions.get(str(session_id))
        if session is None:
            raise LabError("SESSION_NOT_FOUND", "Session not found. Start a new session.", 404)
        return session
