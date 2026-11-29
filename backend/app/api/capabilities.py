"""GET /api/capabilities — what this deployment can do, never the key.

The frontend uses this to decide whether to offer cloud speech and whether to
show "AI assist: key not set". A failure to answer it must never block the app.
"""

from __future__ import annotations

from fastapi import APIRouter

from app.llm.runtime import describe
from app.schemas import CapabilitiesOut

router = APIRouter(tags=["capabilities"])


@router.get("/capabilities", response_model=CapabilitiesOut)
def get_capabilities() -> CapabilitiesOut:
    return CapabilitiesOut(**describe())
