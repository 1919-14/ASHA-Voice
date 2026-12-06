"""Read-back planning: which fields are asked about, in what order, and how."""

from __future__ import annotations

from typing import Any

import pytest

from app.engine.confidence import ScoredField, display_value
from app.engine.planner import (
    READBACK_CAP,
    RISK_ORDER,
    plan_readbacks,
    prompt_english,
    prompt_hinglish,
    risk_rank,
)


def field(
    name: str,
    value: Any,
    status: str = "amber",
    confidence: float = 0.7,
) -> ScoredField:
    return ScoredField(
        name=name,
        value=value,
        display=display_value(name, value),
        confidence=confidence,
        status=status,
    )


class TestSelection:
    def test_only_non_green_fields_are_planned(self) -> None:
        plan = plan_readbacks(
            [
                field("name", "Sunita", status="green", confidence=0.93),
                field("bp", {"sys": 150, "dia": 100}, status="amber", confidence=0.837),
            ]
        )
        assert [item.field for item in plan] == ["bp"]

    def test_no_plan_when_everything_is_green(self) -> None:
        assert plan_readbacks([field("name", "Sunita", status="green")]) == []

    def test_red_fields_are_included(self) -> None:
        plan = plan_readbacks([field("bp", {"sys": 10, "dia": 300}, status="red", confidence=0.0)])
        assert [item.field for item in plan] == ["bp"]

    def test_cap_is_four(self) -> None:
        fields = [
            field("bp", {"sys": 150, "dia": 100}, confidence=0.5),
            field("next_visit", "2026-12-01", confidence=0.5),
            field("weight_kg", 55.0, confidence=0.5),
            field("baby_age_days", 10, confidence=0.5),
            field("pregnancy_months", 7, confidence=0.5),
            field("name", "Sunita", confidence=0.5),
        ]
        assert len(plan_readbacks(fields)) == READBACK_CAP

    def test_cap_is_configurable(self) -> None:
        fields = [field("bp", {"sys": 150, "dia": 100})]
        assert len(plan_readbacks(fields, cap=0)) == 0


class TestOrdering:
    def test_risk_order_beats_confidence(self) -> None:
        """A confident-but-doubtful BP is still asked before a doubtful name."""
        plan = plan_readbacks(
            [
                field("name", "Sunita", confidence=0.6),
                field("bp", {"sys": 150, "dia": 100}, confidence=0.84),
            ]
        )
        assert [item.field for item in plan] == ["bp", "name"]

    def test_equal_risk_asks_the_lower_confidence_first(self) -> None:
        plan = plan_readbacks(
            [
                field("pregnancy_months", 7, confidence=0.8),
                field("pregnancy_weeks", 28, confidence=0.62),
            ]
        )
        assert [item.field for item in plan] == ["pregnancy_weeks", "pregnancy_months"]

    def test_priorities_are_sequential_from_one(self) -> None:
        plan = plan_readbacks(
            [
                field("bp", {"sys": 150, "dia": 100}),
                field("name", "Sunita", confidence=0.8),
            ]
        )
        assert [item.priority for item in plan] == [1, 2]

    def test_risk_rank_orders_the_clinical_fields_first(self) -> None:
        assert risk_rank("bp") < risk_rank("next_visit") < risk_rank("weight_kg")
        assert risk_rank("baby_age_days") < risk_rank("name")
        assert risk_rank("unknown_field") == len(RISK_ORDER)


class TestPrompts:
    @pytest.mark.parametrize(
        ("scored", "hinglish", "english"),
        [
            (
                field("bp", {"sys": 150, "dia": 100}),
                "BP 150 by 100, sahi hai?",
                "Was the blood pressure 150 over 100?",
            ),
            (
                field("weight_kg", 55.0),
                "Vajan 55 kilo, sahi hai?",
                "Was the weight 55 kilos?",
            ),
            (field("name", "Sunita"), "Naam Sunita, sahi hai?", "Is the name Sunita?"),
            (field("village", "Rampur"), "Gaon Rampur, sahi hai?", "Is the village Rampur?"),
            (
                field("pregnancy_months", 7),
                "7 mahine, sahi hai?",
                "Is she 7 months pregnant?",
            ),
            (
                field("pregnancy_weeks", 28),
                "28 hafte, sahi hai?",
                "Is she 28 weeks pregnant?",
            ),
            (
                field("baby_age_days", 10),
                "10 din ka bachcha, sahi hai?",
                "Is the baby 10 days old?",
            ),
            (
                field("next_visit", "2026-12-01"),
                "Agli visit 2026-12-01, sahi hai?",
                "Is the next visit 2026-12-01?",
            ),
            (
                field("symptoms", ["fever", "headache"]),
                "Symptoms fever, headache, sahi hai?",
                "Were the symptoms fever, headache?",
            ),
        ],
    )
    def test_prompt_templates(
        self, scored: ScoredField, hinglish: str, english: str
    ) -> None:
        assert prompt_hinglish(scored) == hinglish
        assert prompt_english(scored) == english

    def test_unknown_field_gets_a_generic_prompt(self) -> None:
        scored = field("visit_type", "anc")
        assert prompt_hinglish(scored) == "anc, sahi hai?"
        assert prompt_english(scored) == "Is anc correct?"


class TestExpectedHarm:
    """POL-2: rank by cost, never by harm alone and never past the guarantees."""

    def test_harm_outranks_a_slightly_more_confident_cheap_field(self) -> None:
        plan = plan_readbacks(
            [
                field("name", "Sunita", confidence=0.70),
                field("bp", {"sys": 150, "dia": 100}, confidence=0.80),
            ],
            mode="expected_harm",
        )
        assert [item.field for item in plan] == ["bp", "name"]

    def test_a_trivial_ask_below_the_threshold_is_dropped(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr("app.engine.config.HARM_THRESHOLD", 0.9)
        plan = plan_readbacks(
            [field("village", "Rampur", confidence=0.84)], mode="expected_harm"
        )
        assert plan == []

    def test_red_is_asked_even_below_the_threshold(self) -> None:
        plan = plan_readbacks(
            [field("bp", {"sys": 400, "dia": 300}, status="red", confidence=0.99)],
            mode="expected_harm",
        )
        assert [item.field for item in plan] == ["bp"]

    def test_green_is_never_asked(self) -> None:
        assert plan_readbacks(
            [field("bp", {"sys": 120, "dia": 80}, status="green", confidence=0.99)],
            mode="expected_harm",
        ) == []

    def test_cap_still_applies(self) -> None:
        fields = [
            field("bp", {"sys": 150, "dia": 100}, confidence=0.5),
            field("blood_sugar", 250, confidence=0.5),
            field("weight_kg", 55.0, confidence=0.5),
            field("baby_age_days", 10, confidence=0.5),
            field("name", "Sunita", confidence=0.5),
        ]
        assert len(plan_readbacks(fields, mode="expected_harm")) == READBACK_CAP

    def test_env_flag_selects_the_planner(self, monkeypatch: pytest.MonkeyPatch) -> None:
        from app.engine.planner import planner_mode

        monkeypatch.setenv("PLANNER", "threshold")
        assert planner_mode() == "threshold"
        monkeypatch.setenv("PLANNER", "expected_harm")
        assert planner_mode() == "expected_harm"
        monkeypatch.setenv("PLANNER", "nonsense")
        assert planner_mode() == "threshold"
