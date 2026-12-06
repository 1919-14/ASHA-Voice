"""PROD-2: cross-visit consistency notices.

Notices are not danger alerts: they compare today with the same patient's last
saved visit and never diagnose. The first test is the identity guard, because
comparing two different patients would be worse than saying nothing.
"""

from __future__ import annotations

from datetime import date

from app.api.extract import extract_response
from app.engine import trends
from app.schemas import ExtractRequest

TODAY = date(2026, 12, 6)


def _prior(**overrides: object) -> dict[str, object]:
    base: dict[str, object] = {
        "date": date(2026, 11, 6),
        "name": "Sunita",
        "village": "Rampur",
        "bp": {"sys": 150, "dia": 100},
    }
    base.update(overrides)
    return base


def _codes(extracted: dict[str, object], prior: dict[str, object]) -> list[str]:
    return [notice.code for notice in trends.notices(extracted, prior, TODAY)]


def test_a_different_patient_is_not_compared() -> None:
    extracted = {"name": "Kavita", "village": "Rampur", "bp": {"sys": 190, "dia": 120}}
    assert _codes(extracted, _prior()) == []


def test_the_same_village_spelled_differently_still_matches() -> None:
    extracted = {"name": "sunita", "village": "Rampoor", "bp": {"sys": 190, "dia": 120}}
    assert "trend_bp_change" in _codes(extracted, _prior())


def test_a_small_bp_change_is_left_alone() -> None:
    extracted = {"name": "Sunita", "village": "Rampur", "bp": {"sys": 165, "dia": 108}}
    assert _codes(extracted, _prior()) == []


def test_bp_beyond_the_delta_is_noticed() -> None:
    extracted = {"name": "Sunita", "village": "Rampur", "bp": {"sys": 190, "dia": 118}}
    notices = trends.notices(extracted, _prior(), TODAY)
    assert [notice.code for notice in notices] == ["trend_bp_change"]
    assert "190/118" in notices[0].message_hinglish


def test_pregnancy_months_going_down_or_jumping() -> None:
    down = {"name": "Sunita", "village": "Rampur", "pregnancy_months": 5}
    jump = {"name": "Sunita", "village": "Rampur", "pregnancy_months": 9}
    assert _codes(down, _prior(pregnancy_months=7, bp=None)) == [
        "trend_pregnancy_decrease"
    ]
    assert _codes(jump, _prior(pregnancy_months=4, bp=None)) == ["trend_pregnancy_jump"]


def test_baby_age_must_match_the_previous_date() -> None:
    # The last visit was 61 days ago with a 100-day-old baby, so today that baby
    # should be 161 days old; 100 is outside the 30-day tolerance.
    prior = _prior(date=date(2026, 10, 6), bp=None, baby_age_days=100)
    assert _codes({"name": "Sunita", "village": "Rampur", "baby_age_days": 100}, prior) == [
        "trend_baby_age"
    ]
    assert _codes({"name": "Sunita", "village": "Rampur", "baby_age_days": 161}, prior) == []


def test_the_api_returns_the_notice_and_the_reason_code() -> None:
    response = extract_response(
        ExtractRequest(
            transcript="sunita ka bp 190 by 118 hai gaon Rampur",
            lang="hinglish",
            asr_confidence=0.9,
            today=TODAY,
            prior={
                "date": "2026-11-06",
                "name": "Sunita",
                "village": "Rampur",
                "bp": {"sys": 150, "dia": 100},
            },
        )
    )
    assert [notice.reason_code for notice in response.trend_notices] == ["trend_bp_change"]
    bp = next(field for field in response.fields if field.name == "bp")
    assert "trend_bp_change" in bp.reasons
