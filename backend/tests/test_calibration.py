"""POL-1: the calibrated probability is monotone, bounded, and optional.

The mapping is fitted on the development split by `eval.calibration`; these tests
check the runtime side, including the required fallback when the file is missing.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

from app.api.extract import extract_response
from app.engine import calibration
from app.schemas import ExtractRequest
from eval.calibration import _pav


def test_pav_output_is_non_decreasing() -> None:
    points = [(0.1, 0.0, 1), (0.2, 1.0, 1), (0.3, 0.0, 1), (0.9, 1.0, 1)]
    fitted = _pav(points)
    probabilities = [value for _raw, value in fitted]
    assert probabilities == sorted(probabilities)


def test_interpolation_clamps_and_connects() -> None:
    points = [[0.2, 0.1], [0.8, 0.9]]
    assert calibration.interpolate(points, 0.0) == 0.1
    assert calibration.interpolate(points, 1.0) == 0.9
    assert abs(calibration.interpolate(points, 0.5) - 0.5) < 1e-9


def test_missing_file_falls_back_to_the_raw_score(monkeypatch, tmp_path: Path) -> None:
    monkeypatch.setattr(calibration, "DATA", tmp_path / "absent.json")
    calibration._mapping.cache_clear()
    try:
        assert calibration.available() is False
        assert calibration.prob_correct("bp", 0.83) == 0.83
    finally:
        calibration._mapping.cache_clear()


def test_the_api_reports_a_probability_when_the_mapping_exists() -> None:
    if not calibration.available():
        return
    response = extract_response(
        ExtractRequest(
            transcript="sunita ka bp 150 by 100 hai",
            lang="hinglish",
            asr_confidence=0.9,
            today=date(2026, 12, 6),
        )
    )
    assert response.fields
    for field in response.fields:
        assert field.prob_correct is not None
        assert 0.0 <= field.prob_correct <= 1.0
