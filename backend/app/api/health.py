"""GET /api/health.

Cheap and dependency-free: it must answer before the database exists, because
the compose healthcheck uses it to decide whether the web container may start.
"""

from __future__ import annotations

from fastapi import APIRouter

from app.config import get_settings
from app.schemas import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Report liveness and the contract version."""
    return HealthResponse(status="ok", version=get_settings().version)
