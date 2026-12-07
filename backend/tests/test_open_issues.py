"""Patient-aware follow-ups for episodic open illness (OPEN-1).

An illness reported on one visit is asked about on the next, only for the same
patient, and stops when the worker says it is over. These are not chronic
conditions: they are short-lived problems with a required follow-up.
"""

from __future__ import annotations

from datetime import date

from app.api.extract import extract_response
from app.schemas import ExtractRequest

TODAY = date(2026, 12, 7)


def _run(transcript: str, prior: dict[str, object] | None = None) -> object:
    return extract_response(
        ExtractRequest(
            transcript=transcript,
            lang="hinglish",
            asr_confidence=0.9,
            today=TODAY,
            prior=prior,  # type: ignore[arg-type]
        )
    )


def _prior(open_issues: list[dict[str, object]]) -> dict[str, object]:
    return {"name": "Sunita", "village": "Rampur", "open_issues": open_issues}


def _fever(opened: str = "2026-12-05") -> dict[str, object]:
    return {
        "code": "fever",
        "opened_at": opened,
        "missing_fields": ["temp_c"],
        "status": "open",
    }


def test_first_mention_opens_a_fever() -> None:
    response = _run("Sunita ko bukhar hai, gaon Rampur.")
    issues = response.meta.open_issues  # type: ignore[attr-defined]
    assert [issue.code for issue in issues] == ["fever"]
    assert issues[0].opened_at == TODAY
    assert issues[0].missing_fields == ["temp_c"]
    assert issues[0].status == "open"


def test_next_visit_asks_a_patient_specific_fever_followup() -> None:
    response = _run(
        "Sunita ko aaj BP 120/80 hai, gaon Rampur.",
        prior=_prior([_fever()]),
    )
    followups = [
        item
        for item in response.readback_plan  # type: ignore[attr-defined]
        if item.reason == "open_issue_followup"
    ]
    assert [item.field for item in followups] == ["temp_c"]
    assert "bukhar" in followups[0].prompt_hinglish
    assert followups[0].skippable is True


def test_resolve_phrase_closes_the_issue() -> None:
    response = _run(
        "Sunita ko bukhar theek ho gaya hai, gaon Rampur.",
        prior=_prior([_fever()]),
    )
    assert response.meta.open_issues == []  # type: ignore[attr-defined]
    assert response.meta.open_issues_resolved == ["fever"]  # type: ignore[attr-defined]
    assert not any(
        item.reason == "open_issue_followup"
        for item in response.readback_plan  # type: ignore[attr-defined]
    )


def test_remention_after_resolution_opens_a_fresh_issue() -> None:
    response = _run("Sunita ko phir bukhar hai, gaon Rampur.")
    issues = response.meta.open_issues  # type: ignore[attr-defined]
    assert [issue.code for issue in issues] == ["fever"]
    assert issues[0].opened_at == TODAY


def test_at_most_two_followups_oldest_first() -> None:
    prior = _prior(
        [
            {
                "code": "wound_infection",
                "opened_at": "2026-12-06",
                "missing_fields": ["temp_c"],
                "status": "open",
            },
            {
                "code": "fever",
                "opened_at": "2026-12-02",
                "missing_fields": ["temp_c"],
                "status": "open",
            },
        ]
    )
    response = _run("Sunita ko aaj BP 120/80 hai, gaon Rampur.", prior=prior)
    followups = [
        item
        for item in response.readback_plan  # type: ignore[attr-defined]
        if item.reason == "open_issue_followup"
    ]
    assert len(followups) <= 2
    assert followups[0].prompt_hinglish.startswith("Pichhli visit ka bukhar")


def test_a_red_value_is_asked_before_a_soft_followup() -> None:
    response = _run(
        "Sunita ko temperature 120 C hai, gaon Rampur.",
        prior=_prior([_fever()]),
    )
    plan = response.readback_plan  # type: ignore[attr-defined]
    assert plan[0].field == "temp_c"
    assert plan[0].reason != "open_issue_followup"


def test_no_prior_still_returns_an_additive_empty_shape() -> None:
    response = _run("Sunita ko BP 120/80 hai, gaon Rampur.")
    assert response.meta.open_issues == []  # type: ignore[attr-defined]
    assert response.meta.open_issues_resolved == []  # type: ignore[attr-defined]
