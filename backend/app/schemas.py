"""Request and response models, mirroring docs/CONTRACT.md exactly.

The contract is the source of truth: changing a shape here means changing
`docs/CONTRACT.md` and its tests in the same commit.
"""

from __future__ import annotations

from datetime import date as Date
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

Lang = Literal["hi", "en", "hinglish"]
NoiseLevel = Literal["low", "high"]
Status = Literal["green", "amber", "red"]
Intent = Literal["confirm", "reject", "correct", "unclear"]

FieldName = Literal[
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
]


class HealthResponse(BaseModel):
    """GET /api/health -> {"status": "ok", "version": "0.1.0"}."""

    status: Literal["ok"] = Field(default="ok")
    version: str


class Alternative(BaseModel):
    """One alternative transcript from the speech engine."""

    text: str = Field(min_length=1, max_length=1000)
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)


class ExtractRequest(BaseModel):
    """POST /api/extract body."""

    transcript: str = Field(min_length=1, max_length=2000)
    alternatives: list[Alternative] = Field(default_factory=list, max_length=3)
    asr_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    lang: Lang = "hinglish"
    noise_level: NoiseLevel = "low"
    today: Date | None = None

    @field_validator("transcript")
    @classmethod
    def transcript_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("transcript must not be blank")
        return value


class FieldOut(BaseModel):
    """One extracted field, scored."""

    name: str
    value: Any
    display: str
    confidence: float
    status: Status
    reasons: list[str] = Field(default_factory=list)
    needs_readback: bool


class ReadbackOut(BaseModel):
    """One question in the read-back plan."""

    field: str
    prompt_hinglish: str
    prompt_en: str
    priority: int


class DangerAlertOut(BaseModel):
    """One matched danger rule. Always explicitly unreviewed."""

    rule_id: str
    message_hinglish: str
    message_en: str
    matched_fields: list[str] = Field(default_factory=list)
    reviewed_by_clinician: bool = False


class Thresholds(BaseModel):
    """Effective thresholds for this response, so the UI can explain a status."""

    green: float
    amber: float


class MetaOut(BaseModel):
    """Context the UI needs but should not recompute."""

    visit_kind: str
    readback_cap: int
    thresholds: Thresholds


class ExtractResponse(BaseModel):
    """POST /api/extract response."""

    normalized_transcript: str
    fields: list[FieldOut] = Field(default_factory=list)
    readback_plan: list[ReadbackOut] = Field(default_factory=list)
    danger_alerts: list[DangerAlertOut] = Field(default_factory=list)
    meta: MetaOut


class AnswerRequest(BaseModel):
    """POST /api/answer body."""

    field: FieldName
    current_value: Any = None
    utterance: str = Field(min_length=1, max_length=1000)
    lang: Lang = "hinglish"


class AnswerResponse(BaseModel):
    """POST /api/answer response. value and display are null unless correcting."""

    intent: Intent
    value: Any = None
    display: str | None = None
