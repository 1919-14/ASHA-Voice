"""POL-4: the audit estimate, separate from the activity metrics."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from app import auth
from app.api.records import get_store
from app.engine import audit
from app.schemas import QualityResponse
from app.storage import Store

router = APIRouter(tags=["quality"])


@router.get("/quality", response_model=QualityResponse)
def quality(
    store: Annotated[Store, Depends(get_store)],
    user: Annotated[dict | None, Depends(auth.require_user)],
) -> QualityResponse:
    """Estimated silent error among accepted fields, from audited visits only."""
    return QualityResponse.model_validate(
        audit.report(
            store.records(
                limit=100_000, owner_id=user["id"] if user else "legacy"
            )
        )
    )
