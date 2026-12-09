"""ARB-1 / ARB-2: a real conflict goes to the model, guarded by type and range.

The point is narrow: everything else stays exactly as it was, and an impossible
value is never stored just because a model said it.
"""

from __future__ import annotations

from datetime import date
from typing import Any

import pytest

from app.api import extract as extract_module
from app.api.extract import _arbitrate, extract_response
from app.nlp import gliner
from app.nlp.extractor import FieldCandidate
from app.schemas import ExtractRequest

TODAY = date(2026, 12, 6)


def _request(transcript: str) -> ExtractRequest:
    return ExtractRequest(
        transcript=transcript, lang="hinglish", asr_confidence=0.9, today=TODAY
    )


def _proposal(codes: list[str], text: str) -> gliner.Proposal:
    return gliner.Proposal(
        "ok",
        {
            "conditions": FieldCandidate(
                name="conditions",
                value=codes,
                span=(0, len(text)),
                match_type="loose",
                match_score=0.7,
                notes=("gliner_proposal",),
            )
        },
    )


class _Immediate:
    def __init__(self, value: gliner.Proposal) -> None:
        self._value = value

    def result(self, timeout: float | None = None) -> gliner.Proposal:
        return self._value


class _FakeSemantic(gliner.GlinerClient):
    def __init__(self, proposal: gliner.Proposal) -> None:
        super().__init__(url="", key="")
        self._proposal = proposal

    def enabled(self) -> bool:  # type: ignore[override]
        return True

    def propose(self, text: str) -> gliner.Proposal:  # type: ignore[override]
        return self._proposal


class _Outcome:
    def __init__(self, values: dict[str, Any]) -> None:
        self.status = "ok"
        self.values = values


class _Provider:
    def __init__(self, values: dict[str, Any]) -> None:
        self._values = values

    def extract(self, transcript: str, today: object = None, lang: object = None) -> _Outcome:
        return _Outcome(self._values)


def _wire(monkeypatch: pytest.MonkeyPatch, proposal: gliner.Proposal, llm: dict[str, Any]) -> None:
    monkeypatch.setattr(gliner, "client", lambda: _FakeSemantic(proposal))
    monkeypatch.setattr(
        gliner, "submit", lambda target, text: _Immediate(target.propose(text))
    )
    monkeypatch.setattr(extract_module, "get_llm", lambda: _Provider(llm))


def test_a_conflict_is_resolved_by_the_model(monkeypatch: pytest.MonkeyPatch) -> None:
    text = "mujhe thyroid hai"
    _wire(
        monkeypatch,
        _proposal(["malaria"], text),
        {"conditions": ["malaria"]},
    )
    payload = extract_response(_request(text))

    conditions = next(field for field in payload.fields if field.name == "conditions")
    assert conditions.value == ["malaria"]
    assert conditions.decided_by == "llm"
    assert payload.meta.gliner_conflicts == 1
    # A tier that contributed is not hidden because the model ran afterwards.
    assert payload.meta.engine == "rules+gliner+llm"


def test_without_a_key_the_rule_value_stands(monkeypatch: pytest.MonkeyPatch) -> None:
    text = "mujhe thyroid hai"
    monkeypatch.setattr(gliner, "client", lambda: _FakeSemantic(_proposal(["malaria"], text)))
    monkeypatch.setattr(
        gliner, "submit", lambda target, text: _Immediate(target.propose(text))
    )
    monkeypatch.setattr(extract_module, "get_llm", lambda: None)

    payload = extract_response(_request(text))
    conditions = next(field for field in payload.fields if field.name == "conditions")
    assert conditions.value == ["thyroid"]
    assert payload.meta.gliner_conflicts == 1
    assert conditions.decided_by != "llm"


def test_an_impossible_value_is_refused_not_clamped() -> None:
    candidates = {
        "blood_sugar": FieldCandidate(
            name="blood_sugar", value=205, span=(0, 3), match_type="strict"
        )
    }
    conflicts = {
        "blood_sugar": FieldCandidate(
            name="blood_sugar", value=205, span=(0, 3), match_type="loose"
        )
    }
    decided = _arbitrate(
        candidates, conflicts, {"blood_sugar": 9000}, lambda name, value: False
    )
    assert decided["blood_sugar"].value == 205
    assert decided["blood_sugar"].notes != ("decided_by_llm", "gliner_rules_conflict")


def test_a_gliner_only_field_is_marked_as_such(monkeypatch: pytest.MonkeyPatch) -> None:
    text = "mujhe thyroid hai"
    _wire(
        monkeypatch,
        gliner.Proposal(
            "ok",
            {
                "medications": FieldCandidate(
                    name="medications",
                    value=["metformin"],
                    span=(0, 0),
                    match_type="loose",
                    match_score=0.7,
                    notes=("gliner_proposal",),
                )
            },
        ),
        {},
    )
    payload = extract_response(_request(text))

    medications = next(field for field in payload.fields if field.name == "medications")
    assert medications.value == ["metformin"]
    assert medications.decided_by == "gliner"
    assert payload.meta.gliner_conflicts == 0
