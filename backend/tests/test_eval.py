"""Metric math on a tiny hand-built dataset, plus determinism of the generators."""

from __future__ import annotations

import random

from eval.build_dataset import build, by_split
from eval.perturb import perturb
from eval.router_cases import ROUTER_CASES
from eval.run import VisitResult, _same, aggregate, router_accuracy


def visit(system: str, **over) -> VisitResult:
    result = VisitResult(system=system, noise="low", kind="antenatal")
    for key, value in over.items():
        setattr(result, key, value)
    return result


class TestAggregate:
    def test_matches_a_hand_calculation(self) -> None:
        """
        Two visits, 4 fields in total:
          v1: 2 fields, 1 wrong before, flagged, worker fixed it -> 0 wrong after
          v2: 2 fields, 1 wrong before, NOT flagged           -> 1 silent error
        silent 1/4 = 25%, accuracy before 50%, after 75%,
        flag recall 1/2 = 50%, precision 1/1 = 100%, read-backs 1/2 = 0.5,
        extra seconds 4 * 0.5 = 2.0
        """
        results = [
            visit(
                "B_gate",
                fields=2,
                wrong_before=1,
                wrong_after=0,
                silent=0,
                flagged=1,
                flagged_wrong=1,
                readbacks=1,
                numeric_fields=1,
                numeric_wrong_before=1,
                numeric_wrong_after=0,
            ),
            visit(
                "B_gate",
                fields=2,
                wrong_before=1,
                wrong_after=1,
                silent=1,
                flagged=0,
                flagged_wrong=0,
                readbacks=0,
                numeric_fields=1,
                numeric_wrong_before=1,
                numeric_wrong_after=1,
            ),
        ]

        summary = aggregate(results)

        assert summary["visits"] == 2
        assert summary["fields"] == 4
        assert set(summary["by_track"]) == {"ANC", "HBNC", "GENERAL"}
        assert summary["silent_error_rate"] == 0.25
        assert summary["accuracy_before"] == 0.5
        assert summary["accuracy_after"] == 0.75
        assert summary["flag_recall"] == 0.5
        assert summary["flag_precision"] == 1.0
        assert summary["readbacks_per_visit"] == 0.5
        assert summary["extra_seconds_per_visit"] == 2.0
        assert summary["share_over_cap"] == 0.0

    def test_an_empty_run_does_not_divide_by_zero(self) -> None:
        summary = aggregate([])

        assert summary["visits"] == 0
        assert summary["silent_error_rate"] == 0.0
        assert summary["readbacks_per_visit"] == 0.0

    def test_counts_read_backs_over_the_cap(self) -> None:
        summary = aggregate([visit("C_readall", fields=5, readbacks=5)])

        assert summary["share_over_cap"] == 1.0

    def test_danger_recall_only_counts_scripted_danger_cases(self) -> None:
        results = [
            visit("B_gate", danger_expected=True, danger_raised=True),
            visit("B_gate", danger_expected=True, danger_raised=False),
            visit("B_gate", danger_expected=False, danger_raised=True),
        ]

        summary = aggregate(results)

        assert summary["danger_cases"] == 2
        assert summary["danger_recall"] == 0.5


class TestSame:
    def test_compares_numbers_dates_and_text(self) -> None:
        assert _same(7, 7)
        assert _same("Sunita", "sunita ")
        assert _same({"sys": 150, "dia": 100}, {"sys": 150, "dia": 100})
        assert _same(["fever", "headache"], ["headache", "fever"])
        assert not _same(150, 115)

    def test_missing_is_never_equal(self) -> None:
        from eval.run import MISSING

        assert not _same(MISSING, 1)
        assert not _same(1, MISSING)


class TestDataset:
    def test_is_180_examples_split_evenly(self) -> None:
        examples = build()

        assert len(examples) == 180
        assert len(by_split(examples, "dev")) == 90
        assert len(by_split(examples, "test")) == 90

    def test_is_track_aware_with_at_least_60_per_track(self) -> None:
        examples = build()
        counts = {track: 0 for track in ("ANC", "HBNC", "GENERAL")}
        for example in examples:
            counts[example.track] += 1
            assert example.track in {"ANC", "HBNC", "GENERAL"}

        assert counts == {"ANC": 60, "HBNC": 60, "GENERAL": 60}

    def test_router_set_is_at_least_60_and_scored(self) -> None:
        assert len(ROUTER_CASES) >= 60
        result = router_accuracy()

        assert result["cases"] == len(ROUTER_CASES)
        assert 0 <= result["accuracy"] <= 1
        assert set(result["by_track"]) == {"ANC", "HBNC", "GENERAL"}

    def test_is_the_same_every_time(self) -> None:
        first = build()
        second = build()

        assert [example.text for example in first] == [example.text for example in second]
        assert [example.truth for example in first] == [example.truth for example in second]

    def test_covers_the_three_visit_kinds(self) -> None:
        kinds = {example.kind for example in build()}

        assert kinds == {"antenatal", "newborn", "immunisation"}

    def test_every_example_has_the_fields_the_extractor_should_find(self) -> None:
        for example in build():
            assert "name" in example.truth
            assert "village" in example.truth
            assert example.text.strip().endswith(".")


class TestPerturb:
    def test_is_reproducible_for_the_same_seed(self) -> None:
        example = build()[0]

        first = perturb(example, "high", random.Random(7))
        second = perturb(example, "high", random.Random(7))

        assert first.text == second.text
        assert first.asr_confidence == second.asr_confidence
        assert first.corrupted == second.corrupted

    def test_high_noise_changes_more_than_low(self) -> None:
        examples = build()[:10]
        low = sum(
            len(perturb(example, "low", random.Random(1)).corrupted) for example in examples
        )
        high = sum(
            len(perturb(example, "high", random.Random(1)).corrupted) for example in examples
        )

        assert high >= low

    def test_low_noise_is_more_confident_than_high(self) -> None:
        example = build()[0]

        low = perturb(example, "low", random.Random(3)).asr_confidence
        high = perturb(example, "high", random.Random(3)).asr_confidence

        assert low > high

    def test_unknown_noise_level_is_rejected(self) -> None:
        try:
            perturb(build()[0], "extreme", random.Random(1))
        except ValueError as error:
            assert "unknown noise level" in str(error)
        else:  # pragma: no cover
            raise AssertionError("expected a ValueError")
