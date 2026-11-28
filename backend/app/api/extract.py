"""POST /api/extract.

One request does everything the client needs for the review screen: normalise,
extract, score, plan the read-backs, evaluate danger rules.
"""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter

from app.engine.confidence import ScoredField, green_threshold, score_candidate
from app.engine.config import AMBER_THRESHOLD, DEFAULT_ASR_CONFIDENCE
from app.engine.planner import READBACK_CAP, plan_readbacks
from app.engine.rules import evaluate_danger, is_plausible
from app.nlp.extractor import extract
from app.schemas import (
    DangerAlertOut,
    ExtractRequest,
    ExtractResponse,
    FieldOut,
    MetaOut,
    ReadbackOut,
    Thresholds,
)

router = APIRouter(tags=["extract"])

# Response order follows the contract's field list, not extraction order.
FIELD_ORDER: tuple[str, ...] = (
    "name",
    "village",
    "visit_type",
    "pregnancy_months",
    "pregnancy_weeks",
    "baby_age_days",
    "bp",
    "weight_kg",
    "symptoms",
    "next_visit",
)


def _sort_key(field: ScoredField) -> int:
    try:
        return FIELD_ORDER.index(field.name)
    except ValueError:
        return len(FIELD_ORDER)


@router.post("/extract", response_model=ExtractResponse)
def post_extract(request: ExtractRequest) -> ExtractResponse:
    """Extract and score one transcript."""
    today = request.today or date.today()

    extraction = extract(request.transcript, today)
    alternatives = [alternative.text for alternative in request.alternatives]
    asr = (
        request.asr_confidence
        if request.asr_confidence is not None
        else DEFAULT_ASR_CONFIDENCE
    )

    def valid(field_name: str, value: object) -> bool:
        return is_plausible(field_name, value, today)

    scored = [
        score_candidate(
            candidate,
            asr_confidence=asr,
            alternatives=alternatives,
            noise_level=request.noise_level,
            today=today,
            is_valid=valid,
        )
        for candidate in extraction.candidates.values()
    ]
    scored.sort(key=_sort_key)

    plan = plan_readbacks(scored)
    alerts = evaluate_danger(
        {name: candidate.value for name, candidate in extraction.candidates.items()},
        extraction.visit_kind,
    )

    return ExtractResponse(
        normalized_transcript=extraction.normalized.text,
        fields=[
            FieldOut(
                name=field.name,
                value=field.value,
                display=field.display,
                confidence=field.confidence,
                status=field.status,
                reasons=list(field.reasons),
                needs_readback=field.needs_readback,
            )
            for field in scored
        ],
        readback_plan=[
            ReadbackOut(
                field=item.field,
                prompt_hinglish=item.prompt_hinglish,
                prompt_en=item.prompt_en,
                priority=item.priority,
            )
            for item in plan
        ],
        danger_alerts=[
            DangerAlertOut(
                rule_id=alert.rule_id,
                message_hinglish=alert.message_hinglish,
                message_en=alert.message_en,
                matched_fields=list(alert.matched_fields),
                reviewed_by_clinician=alert.reviewed_by_clinician,
            )
            for alert in alerts
        ],
        meta=MetaOut(
            visit_kind=extraction.visit_kind,
            readback_cap=READBACK_CAP,
            thresholds=Thresholds(
                green=green_threshold("name", request.noise_level),
                amber=AMBER_THRESHOLD,
            ),
        ),
    )
