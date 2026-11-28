"""POST /api/answer.

Classifies one spoken answer to one read-back question.
"""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter

from app.engine.answer import classify
from app.schemas import AnswerRequest, AnswerResponse

router = APIRouter(tags=["answer"])


@router.post("/answer", response_model=AnswerResponse)
def post_answer(request: AnswerRequest) -> AnswerResponse:
    """Decide whether the worker confirmed, rejected, corrected or was unclear."""
    result = classify(
        field=request.field,
        current_value=request.current_value,
        utterance=request.utterance,
        today=date.today(),
        lang=request.lang,
    )
    return AnswerResponse(
        intent=result.intent,
        value=result.value,
        display=result.display,
    )
