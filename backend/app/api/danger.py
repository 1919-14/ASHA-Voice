"""POST /api/danger — evaluate the rules again on confirmed values.

The extraction response carries alerts for the values as first heard. The worker can
then correct a field, which is exactly the case the rules must not miss: a blood
pressure misheard as 115/70 and confirmed as 150/100 with a headache now matches a rule
that did not match before.

This endpoint is an extension beyond the supplied contract; the contract copy stays
byte-identical. The client calls it once, after verification and before saving, and
falls back to the extraction alerts if the call fails so a visit is never blocked.
"""

from __future__ import annotations

from fastapi import APIRouter

from app.engine.rules import DangerAlert, evaluate_danger
from app.schemas import DangerAlertOut, DangerRequest, DangerResponse

router = APIRouter(tags=["danger"])


def alert_out(alert: DangerAlert) -> DangerAlertOut:
    """One alert as the wire shape. Single source, used by /extract too."""
    return DangerAlertOut(
        rule_id=alert.rule_id,
        message_hinglish=alert.message_hinglish,
        message_en=alert.message_en,
        matched_fields=list(alert.matched_fields),
        reviewed_by_clinician=alert.reviewed_by_clinician,
        severity=alert.severity,  # type: ignore[arg-type]
    )


@router.post("/danger", response_model=DangerResponse)
def post_danger(request: DangerRequest) -> DangerResponse:
    """Every rule that matches these confirmed values."""
    alerts = evaluate_danger(request.fields, request.visit_kind, request.track)
    return DangerResponse(danger_alerts=[alert_out(alert) for alert in alerts])
