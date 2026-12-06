"""The risk-coverage arithmetic, checked on synthetic visits.

The curve itself runs the real extractor (`python -m eval.risk_coverage`); these
tests only pin the definitions, so a refactor cannot quietly change what the
numbers mean.
"""

from __future__ import annotations

import pytest

from eval.risk_coverage import Field, _gate, _lowest_confidence, _random, _residual


def _visits() -> list[list[Field]]:
    return [
        [
            Field("bp", 0.4, wrong=True, flagged=True),
            Field("name", 0.9, wrong=False, flagged=False),
        ],
        [
            Field("bp", 0.95, wrong=False, flagged=False),
            Field("village", 0.6, wrong=True, flagged=False),
        ],
    ]


def test_budget_zero_leaves_every_wrong_field_silent() -> None:
    visits = _visits()
    assert _residual(visits, [set(), set()]) == 0.5


def test_reading_back_a_wrong_field_leaves_one_tenth_of_it() -> None:
    """0.1 for the read-back field plus 1.0 for the village nobody asked about."""
    visits = _visits()
    assert _residual(visits, [{0}, set()]) == pytest.approx(0.275)


def test_lowest_confidence_moves_the_error_down() -> None:
    visits = _visits()
    assert _lowest_confidence(visits, 0) > _lowest_confidence(visits, 1)


def test_random_never_beats_the_informed_order() -> None:
    visits = _visits()
    assert _random(visits, 1) >= _lowest_confidence(visits, 1)


def test_gate_reads_back_the_flagged_field_only() -> None:
    visits = _visits()
    error, readbacks = _gate(visits)
    assert readbacks == 0.5
    assert error == pytest.approx(0.275)
