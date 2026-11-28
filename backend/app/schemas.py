"""Response models shared by the API layer.

Only what the contract defines is added here. New shapes are added with the
endpoint that serves them, and `docs/CONTRACT.md` is updated in the same commit.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """GET /api/health -> {"status": "ok", "version": "0.1.0"}."""

    status: Literal["ok"] = Field(default="ok")
    version: str
