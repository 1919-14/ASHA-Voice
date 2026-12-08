"""Care-track routing.

A note is routed to pregnancy (ANC), newborn (HBNC) or general care before fields
are scored. Routing is a product aid, not a diagnosis: every branch is visible in
the response and an uncertain note stays GENERAL and asks the worker.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Literal

TrackName = Literal["ANC", "HBNC", "GENERAL"]
TRACKS: tuple[TrackName, ...] = ("ANC", "HBNC", "GENERAL")

_TRACKS_PATH = Path(__file__).resolve().parents[1] / "data" / "tracks.json"

# Anchors are stronger than a passing word: a measured pregnancy month or a baby's
# age is direct evidence of the track. A trigger is vocabulary in the note.
_ANCHOR_TO_TRACK = {
    "lmp_date": "ANC",
    "pregnancy_months": "ANC",
    "pregnancy_weeks": "ANC",
    "anc_visit_no": "ANC",
    "baby_age_days": "HBNC",
    "hbnc_day": "HBNC",
    "baby_weight_kg": "HBNC",
}
_STRONG_TRIGGERS = frozenset(
    {
        "garbhvati",
        "garbhavati",
        "pregnant",
        "pregnancy",
        "anc",
        "antenatal",
        "hbnc",
        "newborn",
        "navjat",
        "bachcha",
        "bachche",
        "bachchi",
        "गर्भवती",
        "गर्भ",
        "एएनसी",
        "नवजात",
        "बच्चा",
        "बच्चे",
        "बच्ची",
    }
)


@dataclass(frozen=True)
class TrackDecision:
    """The chosen track and the evidence for it."""

    track: TrackName
    confidence: float
    reason: str
    hits: tuple[str, ...] = ()


@dataclass(frozen=True)
class TrackSpec:
    name: TrackName
    label_en: str
    label_hinglish: str
    triggers: tuple[str, ...]
    anchor_fields: frozenset[str]
    field_order: tuple[str, ...]


@lru_cache(maxsize=1)
def load_tracks() -> dict[str, TrackSpec]:
    raw = json.loads(_TRACKS_PATH.read_text(encoding="utf-8"))
    identity = tuple(raw.get("identity_fields", ()))
    specs: dict[str, TrackSpec] = {}
    for name in TRACKS:
        item = raw["tracks"][name]
        specs[name] = TrackSpec(
            name=name,  # type: ignore[arg-type]
            label_en=str(item.get("label_en", name)),
            label_hinglish=str(item.get("label_hinglish", name)),
            triggers=tuple(str(value) for value in item.get("triggers", ())),
            anchor_fields=frozenset(str(value) for value in item.get("anchor_fields", ())),
            field_order=tuple(
                dict.fromkeys(
                    (
                        *identity,
                        *(str(value) for value in item.get("field_order", ())),
                    )
                )
            ),
        )
    return specs


def _trigger_matches(text: str, trigger: str) -> bool:
    """Latin triggers are whole words; Devanagari is matched as a substring."""
    if not trigger:
        return False
    if trigger.isascii():
        return (
            re.search(
                rf"(?<!\w){re.escape(trigger)}(?!\w)",
                text,
                flags=re.IGNORECASE,
            )
            is not None
        )
    return trigger in text


def classify(
    text: str,
    *,
    candidates: Mapping[str, object] | None = None,
    hint: str | None = None,
) -> TrackDecision:
    """Choose a track from a hint, anchors, then weighted trigger counts.

    A caller-supplied hint wins because it is the patient's stored track. The
    note can still contain a contradictory anchor, but silently switching a
    known patient to another track would be worse than preserving continuity;
    the UI can ask the worker on a later visit.
    """
    normalized_hint = hint.upper() if hint else None
    if normalized_hint in TRACKS:
        return TrackDecision(
            track=normalized_hint,  # type: ignore[arg-type]
            confidence=1.0,
            reason="prior_track",
        )

    specs = load_tracks()
    folded = text.casefold()
    scores = {name: 0.0 for name in TRACKS}
    hits: dict[str, list[str]] = {name: [] for name in TRACKS}
    for name in TRACKS:
        for trigger in specs[name].triggers:
            if _trigger_matches(folded, trigger.casefold()):
                weight = 2.0 if trigger.casefold() in _STRONG_TRIGGERS else 1.0
                scores[name] += weight
                hits[name].append(trigger)

    candidate_names = set(candidates or ())
    anchor_hits = {
        _ANCHOR_TO_TRACK[name]
        for name in candidate_names
        if name in _ANCHOR_TO_TRACK
    }
    for name in anchor_hits:
        scores[name] += 3.0

    # A direct anchor beats incidental vocabulary, except when both anchors are
    # present (for example a mother and baby mentioned together). In that case
    # the stronger trigger count has to break the tie, or we ask.
    if len(anchor_hits) == 1:
        chosen = next(iter(anchor_hits))
        return TrackDecision(
            track=chosen,  # type: ignore[arg-type]
            confidence=0.94,
            reason="anchor",
            hits=tuple(hits[chosen]),
        )

    ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    top_name, top_score = ranked[0]
    second_score = ranked[1][1]
    if top_score == 0:
        return TrackDecision(
            track="GENERAL",
            confidence=0.3,
            reason="no_track_signal",
        )
    if top_score == second_score:
        return TrackDecision(
            track="GENERAL",
            confidence=0.4,
            reason="track_ambiguous",
            hits=tuple(hits["ANC"] + hits["HBNC"]),
        )

    confidence = min(0.92, 0.55 + 0.07 * top_score)
    return TrackDecision(
        track=top_name,  # type: ignore[arg-type]
        confidence=round(confidence, 2),
        reason="triggers",
        hits=tuple(hits[top_name]),
    )


def allowed_fields(track: TrackName) -> frozenset[str]:
    """The identity fields plus only the active track's clinical fields."""
    return frozenset(load_tracks()[track].field_order)


def field_order(track: TrackName) -> tuple[str, ...]:
    return load_tracks()[track].field_order


def track_label(track: TrackName, lang: str = "en") -> str:
    spec = load_tracks()[track]
    return spec.label_hinglish if lang == "hinglish" else spec.label_en


def track_for_visit_kind(visit_kind: str) -> TrackName:
    """Backward-compatible bridge for old callers and stored records."""
    if visit_kind == "antenatal":
        return "ANC"
    if visit_kind == "newborn":
        return "HBNC"
    return "GENERAL"
