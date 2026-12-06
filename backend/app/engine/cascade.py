"""NLP-4: a cost-aware cascade over rules, tagger and the optional model.

The rules always run. The tagger runs only when a required field is missing or
not green, and fills only a name it can resolve against the shipped lexicon. The
optional model runs only if the field is still unresolved. Each tier is therefore
visible in `meta.tiers_used`, and a transcript that the rules settle never leaves
the device.

`CASCADE_THRESHOLD` may raise the bar for what counts as settled; the default is
the green threshold, which is the same line the rest of the engine uses.
"""

from __future__ import annotations

import os
from collections.abc import Sequence

from app.engine import config
from app.engine.confidence import ScoredField
from app.nlp import lexicon
from app.nlp.extractor import FieldCandidate
from app.nlp.tagger import first_entity

REQUIRED_FIELDS: tuple[str, ...] = ("name", "bp")
TIERS: tuple[str, ...] = ("rules", "tagger", "llm")


def threshold() -> float:
    """The confidence a required field must reach to stop the cascade."""
    raw = os.environ.get("CASCADE_THRESHOLD", "")
    try:
        value = float(raw)
    except ValueError:
        return config.GREEN_THRESHOLD
    return min(max(value, 0.0), 1.0) if raw else config.GREEN_THRESHOLD


def unmet(
    scored: Sequence[ScoredField], required: Sequence[str] = REQUIRED_FIELDS
) -> list[str]:
    """Required fields that are absent, not green, or below the cascade line."""
    by_name = {field.name: field for field in scored}
    missing: list[str] = []
    for name in required:
        field = by_name.get(name)
        if (
            field is None
            or field.status != config.STATUS_GREEN
            or field.confidence < threshold()
        ):
            missing.append(name)

    return missing


def tagger_candidate(text: str) -> FieldCandidate | None:
    """A name only when the tagger's span resolves to a lexicon name at 0.9+.

    The tagger is weak on hand-written messy transcripts (NLP-3 reports the gap),
    so its output is never trusted as a raw string. A span that cannot be resolved
    is dropped and the cascade moves on.
    """
    span = first_entity(text, "NAME")
    if not span:
        return None
    resolved = lexicon.best_name(span)
    if resolved is None:
        return None
    name, score = resolved
    if score < 0.9:
        return None
    return FieldCandidate(
        name="name",
        value=name,
        span=(0, 0),
        match_type="loose",
        match_score=score,
        notes=("tagger_fallback",),
    )
