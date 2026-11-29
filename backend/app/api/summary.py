"""POST /api/summarize — an optional model summary with a keyless fallback.

The records screen calls this after a visit is saved or edited. Without a key the
deterministic template still answers, so the feature never disappears.
"""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.llm.limits import client_id, limits
from app.llm.runtime import get_llm
from app.schemas import SummaryRequest, SummaryResponse
from app.summary import local_summary

router = APIRouter(tags=["summary"])


@router.post("/summarize", response_model=SummaryResponse)
def post_summary(
    payload: SummaryRequest, http_request: Request
) -> SummaryResponse:
    summary = local_summary(payload.fields, payload.visit_kind)
    engine = "rules"
    llm_status = "disabled"

    provider = get_llm()
    if provider is not None:
        peer = http_request.client.host if http_request.client else None
        forwarded = http_request.headers.get("x-forwarded-for")
        blocked = limits.allow_llm(client_id(peer, forwarded))
        if blocked is not None:
            llm_status = blocked
        else:
            writer = getattr(provider, "summarize", None)
            if writer is not None:
                try:
                    written = writer(
                        payload.fields,
                        transcript=payload.transcript,
                        lang=payload.lang,
                    )
                except Exception:  # noqa: BLE001 - optional feature, never fatal
                    llm_status = "error"
                else:
                    if written:
                        summary = written
                        engine = "rules+llm"
                        llm_status = "ok"
                    else:
                        llm_status = "error"

    return SummaryResponse(summary=summary, engine=engine, llm_status=llm_status)
