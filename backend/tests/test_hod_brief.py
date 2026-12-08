"""The HOD brief must stay a projection of the result files.

The brief is generated, so this only checks that the generator still finds every
figure it quotes. A changed result table should break this test, not the page.
"""

from __future__ import annotations

from eval.hod_brief import numbers, render


def test_every_quoted_figure_is_found() -> None:
    values = numbers()
    assert values["gate_silent"].endswith("%") is False  # the template adds it
    page = render(values)
    assert "%" in page and "%%" not in page
    for key in (
        "gate_silent",
        "gate_accuracy",
        "coverage_error",
        "budget_random",
        "budget_lowest",
        "danger",
    ):
        assert values[key]
