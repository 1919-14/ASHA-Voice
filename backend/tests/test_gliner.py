"""GLNR-4: the semantic tier is additive, bounded and failure-tolerant.

Every test here runs without a network and without a key. The point is that a
dead Space changes nothing a health worker sees, and that a proposal never
overwrites a rule.
"""

from __future__ import annotations

from datetime import date

import httpx
import pytest

from app import config
from app.api.extract import extract_response
from app.nlp import gliner
from app.nlp.extractor import CONDITION_PATTERNS, PROCEDURE_PATTERNS
from app.schemas import ExtractRequest

TODAY = date(2026, 12, 6)


def _request(transcript: str) -> ExtractRequest:
    return ExtractRequest(
        transcript=transcript, lang="hinglish", asr_confidence=0.9, today=TODAY
    )


def _client(handler: gliner.Handler) -> gliner.GlinerClient:
    return gliner.GlinerClient(
        url="https://example.invalid",
        key="test-key",
        transport=httpx.MockTransport(handler),
    )


def test_long_digit_runs_never_leave_the_device() -> None:
    text = "mera phone 9876543210 hai aur RCH 123456789, sugar 205"
    stripped = gliner.strip_private(text)
    assert "9876543210" not in stripped
    assert "123456789" not in stripped
    assert "205" in stripped


def test_spans_canonicalise_onto_the_rule_codes() -> None:
    entities = {
        "condition": [{"text": "heart desease", "confidence": 0.9}],
        "procedure": [{"text": "enjio plasty", "confidence": 0.8}],
        "patient_name": [{"text": "sunita", "confidence": 0.9}],
    }
    candidates = gliner.candidates_from_entities(entities)
    assert candidates["conditions"].value == ["heart_disease"]
    assert candidates["procedures"].value == ["angioplasty"]
    assert candidates["name"].value == "Sunita"
    assert gliner.canonical_code("heart desease", CONDITION_PATTERNS) == "heart_disease"
    assert gliner.canonical_code("enjio plasty", PROCEDURE_PATTERNS) == "angioplasty"


def test_a_low_confidence_name_is_not_proposed() -> None:
    entities = {"patient_name": [{"text": "kya", "confidence": 0.2}]}
    assert gliner.candidates_from_entities(entities) == {}


def test_three_failures_open_the_circuit_and_stop_the_calls() -> None:
    calls = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        return httpx.Response(500, json={"detail": "boom"})

    client = _client(handler)
    assert client.propose("mera naam sunita hai").status == "error"
    assert client.propose("mera naam sunita hai").status == "error"
    assert client.propose("mera naam sunita hai").status == "error"
    assert client.propose("mera naam sunita hai").status == "circuit_open"
    assert calls["n"] == 3


def test_a_timeout_is_a_status_not_an_exception() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.TimeoutException("slow")

    assert _client(handler).propose("sugar 205").status == "timeout"


def test_no_url_and_key_means_disabled() -> None:
    assert gliner.GlinerClient().enabled() is False
    assert gliner.GlinerClient().propose("sugar 205").status == "disabled"


class FakeSemantic(gliner.GlinerClient):
    """A Space that answers instantly, so the wiring can be tested."""

    def __init__(self, proposal: gliner.Proposal) -> None:
        super().__init__(url="", key="")
        self._proposal = proposal

    def enabled(self) -> bool:  # type: ignore[override]
        return True

    def propose(self, text: str) -> gliner.Proposal:  # type: ignore[override]
        return self._proposal


def test_a_proposal_fills_a_field_the_rules_missed(monkeypatch: pytest.MonkeyPatch) -> None:
    proposal = gliner.Proposal(
        "ok",
        {
            "medications": gliner.FieldCandidate(
                name="medications",
                value=["levothyroxine"],
                span=(0, 0),
                match_type="loose",
                match_score=0.7,
                notes=("gliner_proposal",),
            )
        },
    )
    monkeypatch.setattr(gliner, "client", lambda: FakeSemantic(proposal))
    monkeypatch.setattr(
        gliner, "submit", lambda target, text: _Immediate(target.propose(text))
    )

    payload = extract_response(_request("mujhe thyroid hai"))
    medications = [field for field in payload.fields if field.name == "medications"]
    assert medications and medications[0].value == ["levothyroxine"]
    assert payload.meta.gliner_status == "ok"
    assert "gliner" in payload.meta.tiers_used
    assert payload.meta.engine == "rules+gliner"


class _Immediate:
    def __init__(self, value: gliner.Proposal) -> None:
        self._value = value

    def result(self, timeout: float | None = None) -> gliner.Proposal:
        return self._value


def test_a_denied_condition_is_not_proposed_back(monkeypatch: pytest.MonkeyPatch) -> None:
    """The Space reads spans, not "nahi hai"."""
    proposal = gliner.Proposal(
        "ok",
        {
            "conditions": gliner.FieldCandidate(
                name="conditions",
                value=["malaria"],
                span=(0, 0),
                match_type="loose",
                match_score=0.7,
                notes=("gliner_proposal",),
            )
        },
    )
    monkeypatch.setattr(gliner, "client", lambda: FakeSemantic(proposal))
    monkeypatch.setattr(
        gliner, "submit", lambda target, text: _Immediate(target.propose(text))
    )

    payload = extract_response(_request("mujhe malaria nahi hai"))
    assert not any(field.name == "conditions" for field in payload.fields)


def test_a_dead_tier_leaves_the_rules_answer_untouched(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(config.GLINER_URL_ENV, "https://example.invalid")
    monkeypatch.setenv(config.GLINER_API_KEY_ENV, "test-key")
    gliner.reset_client()

    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("down")

    monkeypatch.setattr(gliner, "_client", _client(handler))
    payload = extract_response(_request("mujhe sugar 205 hai"))

    assert payload.meta.gliner_status in {"error", "timeout"}
    assert payload.meta.engine == "rules"
    assert any(field.name == "blood_sugar" for field in payload.fields)
    gliner.reset_client()


def test_with_no_configuration_the_tier_is_disabled() -> None:
    payload = extract_response(_request("mujhe sugar 205 hai"))
    assert payload.meta.gliner_status == "disabled"
    assert "gliner" not in payload.meta.tiers_used
