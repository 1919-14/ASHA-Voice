"""Combine rule candidates with the model's, without trusting the model.

The thesis of the project is that a fluent model can still be wrong, so agreement
is the only thing that raises confidence. A value only the model produced is
marked `llm_only`, capped below green, and read back; a disagreement keeps the
rule value and drops agreement to zero, which sends it to a read-back too.
"""

from __future__ import annotations

from dataclasses import replace

from app.nlp.extractor import FieldCandidate


def _same(left: object, right: object) -> bool:
    if isinstance(left, dict) and isinstance(right, dict):
        return left.keys() == right.keys() and all(
            _same(left[key], right[key]) for key in left
        )
    if isinstance(left, list) and isinstance(right, list):
        return [str(item) for item in left] == [str(item) for item in right]
    if isinstance(left, int | float) and isinstance(right, int | float):
        return abs(float(left) - float(right)) < 1e-9
    return str(left).strip().lower() == str(right).strip().lower()


def merge_candidates(
    rules: dict[str, FieldCandidate],
    llm_values: dict[str, object],
) -> dict[str, FieldCandidate]:
    """Rules first; the model can add, agree or disagree, never silently replace."""
    merged = dict(rules)

    for name, value in llm_values.items():
        current = merged.get(name)
        if current is None:
            merged[name] = FieldCandidate(
                name=name,
                value=value,
                span=(0, 0),
                match_type="loose",
                match_score=0.0,
                llm_agreement=0.0,
                notes=("llm_only",),
            )
            continue

        if _same(current.value, value):
            merged[name] = replace(
                current,
                llm_agreement=1.0,
                notes=("llm_rules_agree",),
            )
            continue

        # The model read the sentence; the rules only matched a shape. When the
        # rules match was inexact (fuzzy or positional), keeping the rule value is
        # how a fabricated name reached the record: "rukhsana" fuzzy-matched
        # "Sapna" at the bare threshold while the model answered correctly. The
        # model's value is used for display, but the disagreement still scores 0.0
        # so the field is amber and read back: neither engine is trusted alone.
        if current.match_type == "loose":
            merged[name] = replace(
                current,
                value=value,
                llm_agreement=0.0,
                notes=("llm_rules_disagree", "llm_preferred_over_loose_rule"),
            )
            continue

        merged[name] = replace(
            current,
            llm_agreement=0.0,
            notes=("llm_rules_disagree",),
        )

    return merged
