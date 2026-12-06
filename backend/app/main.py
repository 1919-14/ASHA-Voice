"""Application entry point.

Routers are mounted under /api because nginx proxies /api/* without stripping
the prefix. Starting the process must not touch the network or the database.
"""

from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import (
    answer,
    capabilities,
    danger,
    extract,
    fed,
    health,
    quality,
    records,
    summary,
    transcribe,
)
from app.config import APP_NAME, get_settings

# Opt-in: set only by the single-container live demo (Hugging Face Space).
# In docker compose the frontend is served by nginx and this stays unset.
STATIC_DIR_ENV = "ASHA_STATIC_DIR"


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
    app.include_router(quality.router, prefix="/api")
    app.include_router(fed.router, prefix="/api")
    app.include_router(danger.router, prefix="/api")
    app.include_router(capabilities.router, prefix="/api")
    app.include_router(transcribe.router, prefix="/api")
    app.include_router(summary.router, prefix="/api")
    _mount_static(app)
    return app


def _mount_static(app: FastAPI) -> None:
    """Serve a built single-page app, if and only if ASHA_STATIC_DIR points at one.

    Registered after every /api route, so the API always wins. `/api/...` is never
    answered with index.html: a missing endpoint must stay a 404.
    """
    directory = os.environ.get(STATIC_DIR_ENV)
    if not directory:
        return

    root = Path(directory)
    index = root / "index.html"
    if not index.is_file():
        return

    assets = root / "assets"
    if assets.is_dir():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def single_page(path: str) -> FileResponse:
        if path == "api" or path.startswith("api/"):
            raise HTTPException(status_code=404)

        candidate = root / path
        if path and candidate.is_file() and root.resolve() in candidate.resolve().parents:
            return FileResponse(candidate)
        # Same rule as nginx in compose: the shell is revalidated on every load, and
        # the hashed assets under /assets are safe to keep. Without this header a
        # returning browser could keep an old index.html and never see a new build.
        return FileResponse(
            index, headers={"Cache-Control": "no-cache, must-revalidate"}
        )


app = create_app()
