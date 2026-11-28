"""Application entry point.

Routers are mounted under /api because nginx proxies /api/* without stripping
the prefix. Starting the process must not touch the network or the database.
"""

from __future__ import annotations

from fastapi import FastAPI

from app.api import answer, danger, extract, health, records
from app.config import APP_NAME, get_settings


def create_app() -> FastAPI:
    """Build the ASGI app. Split out so tests can build fresh instances."""
    settings = get_settings()
    app = FastAPI(
        title=APP_NAME,
        version=settings.version,
        description=(
            "Voice-first visit records for ASHA workers. Confidence-gated "
            "read-back. Demo only; not medical advice."
        ),
    )
    app.include_router(health.router, prefix="/api")
    app.include_router(extract.router, prefix="/api")
    app.include_router(answer.router, prefix="/api")
    app.include_router(records.router, prefix="/api")
    app.include_router(danger.router, prefix="/api")
    return app


app = create_app()
