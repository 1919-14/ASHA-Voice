"""Request and response models, mirroring docs/CONTRACT.md exactly.

The contract is the source of truth: changing a shape here means changing
`docs/CONTRACT.md` and its tests in the same commit.
"""

from __future__ import annotations

import math
from datetime import date as Date
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

Lang = Literal["hi", "en", "hinglish"]
NoiseLevel = Literal["low", "high"]
Status = Literal["green", "amber", "red"]
Intent = Literal["confirm", "reject", "correct", "unclear"]
Track = Literal["ANC", "HBNC", "GENERAL"]

def _reject_non_finite(value: Any) -> Any:
    """Reject NaN/Infinity wherever a request accepts free-form JSON.

    Python's JSON parser accepts these non-standard tokens, but they are not
    representable in JSON responses and SQLite turns NaN into NULL. Silently
    changing a value is worse than telling the caller their payload is invalid.
    """
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError("must contain only finite numbers")
    if isinstance(value, dict):
        for item in value.values():
            _reject_non_finite(item)
    elif isinstance(value, list | tuple):
        for item in value:
            _reject_non_finite(item)
    return value


FieldName = Literal[
    "name",
    "village",
    "visit_type",
    "pregnancy_months",
    "pregnancy_weeks",
    "baby_age_days",
    "bp",
    "weight_kg",
    "blood_sugar",
    "conditions",
    "procedures",
    "medications",
    "symptoms",
    "next_visit",
]


class HealthResponse(BaseModel):
    """GET /api/health -> {"status": "ok", "version": "0.2.2"}."""

    status: Literal["ok"] = Field(default="ok")
    version: str


class Alternative(BaseModel):
    """One alternative transcript from the speech engine."""

    text: str = Field(min_length=1, max_length=1000)
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)


class OpenIssue(BaseModel):
    """One episodic illness that is still being followed up (OPEN-1).

    `opened_at` is when the worker first reported it, `last_asked_at` the last
    visit that asked about it, and `missing_fields` the follow-up values that
    were not heard yet. `resolved` issues are reported separately and dropped
    from the active list.
    """

    code: str = Field(min_length=1, max_length=40)
    opened_at: Date
    last_asked_at: Date | None = None
    missing_fields: list[str] = Field(default_factory=list)
    status: Literal["open", "resolved", "snoozed"] = "open"


class PriorVisit(BaseModel):
    """The same patient's last saved visit, for consistency checks (PROD-2)."""

    date: Date | None = None
    name: str | None = Field(default=None, max_length=100)
    village: str | None = Field(default=None, max_length=100)
    bp: dict[str, int] | None = None
    pregnancy_months: float | None = None
    baby_age_days: float | None = None
    blood_sugar: float | None = None
    # The patient's known conditions ("diabetes", "hypertension", "thyroid", ...).
    # Only these are asked about when a value is missing (PROD-4).
    conditions: list[str] = Field(default_factory=list)
    # Additive (OPEN-1): episodic illnesses still open at the last visit. Only
    # used when `trends.same_patient` says this is the same person.
    open_issues: list[OpenIssue] = Field(default_factory=list)
    # Additive (WF-A1): the patient's stored care track. A hint, not a diagnosis;
    # the note still wins when no matching patient is known.
    active_track: Track | None = None


class LexiconHints(BaseModel):
    """FED-1: what this device has learned from its own corrections."""

    aliases: dict[str, str] = Field(default_factory=dict)
    names: list[str] = Field(default_factory=list, max_length=200)
    villages: list[str] = Field(default_factory=list, max_length=200)
    corrections: dict[str, int] = Field(default_factory=dict)


class ExtractRequest(BaseModel):
    """POST /api/extract body."""

    transcript: str = Field(min_length=1, max_length=2000)
    alternatives: list[Alternative] = Field(default_factory=list, max_length=3)
    asr_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    lang: Lang = "hinglish"
    noise_level: NoiseLevel = "low"
    today: Date | None = None
    prior: PriorVisit | None = None
    # POL-4: tests and repeat runs pin the audit decision; production derives it
    # from the visit itself so the same note audits the same way twice.
    audit_seed: int | None = None
    # Additive (FED-1): local, per-device corrections. Never required.
    lexicon_hints: LexiconHints | None = None
    # Additive (WF-A1): optional track hint from the matched patient/profile.
    # Invalid values are rejected rather than silently treated as a track.
    track: Track | None = None
    # Additive (UTH): return the calls this request actually made, for the
    # under-the-hood page. Off by default: the normal response stays small.
    trace: bool = False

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
    # Additive (POL-1): calibrated probability that this field is right.
    prob_correct: float | None = None
    # Additive (DYNAMIC): labels and unit for config-driven measurements. Older
    # clients ignore them and fall back to the field name.
    label_en: str | None = None
    label_hinglish: str | None = None
    unit: str | None = None
    # Additive (ARB): which engine decided this field. `rules` unless the
    # semantic tier supplied it (`gliner`) or the model resolved a conflict
    # (`llm`), so a demo can say where a value came from.
    decided_by: str = "rules"


class ReadbackOut(BaseModel):
    """One question in the read-back plan."""

    field: str
    prompt_hinglish: str
    prompt_en: str
    priority: int
    # Additive (PROD-1): one sentence the worker can read or hear on request.
    why_hinglish: str = ""
    why_en: str = ""
    # Additive (PROD-4): the worker may decline the question with a reason when
    # the patient does not have this condition; the reason is stored, not ignored.
    skippable: bool = False
    # POL-4: a green field sampled for a random audit, presented identically.
    audit: bool = False
    # Additive (OPEN-1): "open_issue_followup" marks a patient-specific question
    # about an illness still open from an earlier visit.
    reason: str | None = None


class TrendNoticeOut(BaseModel):
    """One cross-visit change worth confirming. Never a diagnosis."""

    field: str
    reason_code: str
    previous: str
    current: str
    message_hinglish: str
    message_en: str


class DangerAlertOut(BaseModel):
    """One matched danger rule. Always explicitly unreviewed."""

    rule_id: str
    message_hinglish: str
    message_en: str
    matched_fields: list[str] = Field(default_factory=list)
    reviewed_by_clinician: bool = False
    # Additive (WF-A3): a risk note is shown but is not an emergency alert.
    severity: Literal["alert", "note"] = "alert"


class DangerRequest(BaseModel):
    """Confirmed field values, and the visit kind the rules should be scoped to."""

    fields: dict[str, Any] = Field(default_factory=dict)
    visit_kind: str = "general"
    # Additive (WF-A3): authoritative track. Omitted callers keep visit_kind.
    track: Track | None = None

    @field_validator("fields")
    @classmethod
    def fields_finite(cls, value: dict[str, Any]) -> dict[str, Any]:
        return _reject_non_finite(value)


class DangerResponse(BaseModel):
    """Alerts for the confirmed values. Empty when nothing matches."""

    danger_alerts: list[DangerAlertOut] = Field(default_factory=list)


class Thresholds(BaseModel):
    """Effective thresholds for this response, so the UI can explain a status."""

    green: float
    amber: float


class SummaryRequest(BaseModel):
    """POST /api/summarize body. The browser sends the confirmed values."""

    fields: dict[str, Any] = Field(default_factory=dict)
    visit_kind: str = "general"
    transcript: str = Field(default="", max_length=1000)
    lang: Lang = "hinglish"

    @field_validator("fields")
    @classmethod
    def fields_finite(cls, value: dict[str, Any]) -> dict[str, Any]:
        return _reject_non_finite(value)


class SummaryResponse(BaseModel):
    """A visit summary, with the engine that wrote it."""

    summary: str
    engine: str = "rules"
    llm_status: str = "disabled"


class CapabilitiesOut(BaseModel):
    """GET /api/capabilities. Booleans only when a key is set; never the key."""

    llm: bool
    stt: bool
    # Additive: the in-app helper, which has its own key and can be on by itself.
    chat: bool = False
    llm_model: str
    stt_model: str
    chat_model: str = ""


class ChatTurn(BaseModel):
    """One message in the helper conversation. Only these two roles exist."""

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=600)


class ChatRequest(BaseModel):
    """POST /api/chat body.

    `screen`, `phase` and `focus` are app state names, never patient data: they
    let the helper answer about the screen the worker is looking at.
    """

    messages: list[ChatTurn] = Field(min_length=1, max_length=12)
    lang: Lang = "hinglish"
    screen: str = Field(default="visit", max_length=40)
    phase: str = Field(default="idle", max_length=40)
    focus: str = Field(default="", max_length=40)


class ChatResponse(BaseModel):
    """A short plain-text answer, with the engine that wrote it."""

    reply: str = Field(min_length=1, max_length=800)
    engine: str = "rules"
    llm_status: str = "disabled"


class NameCheck(BaseModel):
    """The patient's name as each engine heard it on the same clip.

    `agree` is true whenever the two readings cannot be told apart, and also when
    one engine named nobody: a missing name is not a disagreement.
    """

    browser_name: str | None = None
    whisper_name: str | None = None
    agree: bool = True


class TranscribeResponse(BaseModel):
    """POST /api/transcribe.

    `name_check` is only present when the request carried the browser transcript
    (`text`), so an older caller sees the same shape as before.
    """

    text: str
    language: str | None = None
    asr_confidence: float | None = None
    engine: str
    name_check: NameCheck | None = None


class KinReference(BaseModel):
    """A patient named only by relation, as in "Ramesh ki wife ka BP".

    `head` is null when the note used a possessive ("mere pati ka BP"), so the
    planner can ask for the patient's name without inventing one.
    """

    head: str | None = None
    relation: str


class MetaOut(BaseModel):
    """Context the UI needs but should not recompute.

    `engine` and `llm_status` are additive: without a key they are "rules" and
    "disabled", so a keyless response still says plainly what produced it.
    """

    visit_kind: str
    readback_cap: int
    thresholds: Thresholds
    engine: str = "rules"
    llm_status: str = "disabled"
    # Additive: present only when the note names the patient by relation.
    kin_reference: KinReference | None = None
    # Additive (PROD-4): the patient's active condition profile after this note,
    # and any conditions the note says are cured. The client stores the active
    # list and sends it back as `prior.conditions`; a cured condition is never
    # asked about again until the patient says it is back.
    conditions_active: list[str] = Field(default_factory=list)
    conditions_resolved: list[str] = Field(default_factory=list)
    # Additive (NLP-4): which tiers ran, and whether a third party was called.
    tiers_used: list[str] = Field(default_factory=list)
    llm_called: bool = False
    # Additive (GLNR): what the semantic tier did. `disabled` without a URL and
    # key, `ok` when it proposed, and `timeout`/`circuit_open`/`error` when the
    # visit was answered by rules alone.
    gliner_status: str = "disabled"
    # Additive (ARB): slots where the rules and the semantic tier disagreed.
    gliner_conflicts: int = 0
    # Additive (OPEN-1): episodic illnesses still open after this note, and the
    # ones the note says are over. The client stores the active list and sends
    # it back as `prior.open_issues`.
    open_issues: list[OpenIssue] = Field(default_factory=list)
    open_issues_resolved: list[str] = Field(default_factory=list)
    # Additive (WF-A1): the chosen care track and why. Existing clients can
    # ignore these; `visit_kind` remains for compatibility.
    track: Track = "GENERAL"
    track_confidence: float = 1.0
    track_reason: str = "not_routed"
    # Additive (UTH): only filled when the request asked for `trace`.
    trace: list[dict[str, Any]] = Field(default_factory=list)


class ExtractResponse(BaseModel):
    """POST /api/extract response."""

    normalized_transcript: str
    fields: list[FieldOut] = Field(default_factory=list)
    readback_plan: list[ReadbackOut] = Field(default_factory=list)
    trend_notices: list[TrendNoticeOut] = Field(default_factory=list)
    danger_alerts: list[DangerAlertOut] = Field(default_factory=list)
    meta: MetaOut


class AnswerRequest(BaseModel):
    """POST /api/answer body."""

    # Dynamic measurements are configured as data, so this cannot be a closed
    # literal. Unknown names still return "unclear" rather than 422.
    field: str = Field(min_length=1, max_length=40)
    current_value: Any = None
    utterance: str = Field(min_length=1, max_length=1000)
    lang: Lang = "hinglish"

    @field_validator("current_value")
    @classmethod
    def current_value_finite(cls, value: Any) -> Any:
        return _reject_non_finite(value)


class AnswerResponse(BaseModel):
    """POST /api/answer response. value and display are null unless correcting."""

    intent: Intent
    value: Any = None
    display: str | None = None


# ---------------------------------------------------------------------------
# Records: an extension beyond the supplied contract. See docs/RECORDS_API.md.
# ---------------------------------------------------------------------------


class FieldRecord(BaseModel):
    """One stored field, as the browser had it when the record was saved."""

    name: str = Field(min_length=1, max_length=40)
    value: Any = None
    display: str = ""
    status: Status = "green"
    corrected: bool = False
    label_en: str | None = None
    label_hinglish: str | None = None
    unit: str | None = None

    @field_validator("value")
    @classmethod
    def value_finite(cls, value: Any) -> Any:
        return _reject_non_finite(value)


class SkippedField(BaseModel):
    """A declined question and the worker's reason. Never silently dropped."""

    field: str = Field(min_length=1, max_length=40)
    reason: str = Field(min_length=1, max_length=300)


class RecordStats(BaseModel):
    """POL-4: how many accepted fields were audited, and how many were wrong."""

    audits: int = Field(default=0, ge=0)
    audit_errors: int = Field(default=0, ge=0)


class RecordIn(BaseModel):
    """A visit record, keyed by the browser-generated id."""

    id: str = Field(min_length=1, max_length=100)
    saved_at: str
    visit_kind: str = "general"
    transcript: str = ""
    lang: Lang = "hinglish"
    noise_level: NoiseLevel = "low"
    asr_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    fields: list[FieldRecord] = Field(default_factory=list)
    skipped: list[SkippedField] = Field(default_factory=list)
    # PROD-4: the patient's conditions after this visit, so the next visit asks
    # only what this patient actually has.
    conditions_active: list[str] = Field(default_factory=list)
    # Additive (OPEN-1): episodic illnesses still open after this visit.
    open_issues: list[OpenIssue] = Field(default_factory=list)
    stats: RecordStats = Field(default_factory=RecordStats)
    corrections: int = 0
    readbacks: int = 0
    alerts: list[str] = Field(default_factory=list)
    duration_ms: int | None = None
    summary: str = Field(default="", max_length=600)

    @field_validator("saved_at")
    @classmethod
    def _check_timestamp(cls, value: str) -> str:
        try:
            datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError as error:
            raise ValueError("must be an ISO-8601 timestamp") from error
        return value

    @field_validator("corrections", "readbacks", "duration_ms")
    @classmethod
    def _check_counts(cls, value: int | None) -> int | None:
        if value is not None and value < 0:
            raise ValueError("must not be negative")
        return value


class RecordSaved(BaseModel):
    """POST /api/records response. `created` is false for an id already stored."""

    id: str
    created: bool


class RecordUpdate(BaseModel):
    """Editable parts of a stored record. Anything omitted is left alone."""

    fields: list[FieldRecord] | None = None
    summary: str | None = Field(default=None, max_length=600)
    corrections: int | None = Field(default=None, ge=0)
    # Additive (OPEN-2): the worker can cure a condition or an open illness
    # from the records screen. Omitted means "leave as stored".
    conditions_active: list[str] | None = None
    open_issues: list[OpenIssue] | None = None


class RecordUpdated(BaseModel):
    """PUT /api/records/{id} response."""

    id: str
    updated: bool


class StoredRecord(RecordIn):
    received_at: str


class RecordsResponse(BaseModel):
    records: list[StoredRecord] = Field(default_factory=list)
    count: int = 0


class SyncRequest(BaseModel):
    """Records are validated one by one, so one bad item cannot sink the batch."""

    records: list[dict[str, Any]] = Field(default_factory=list, max_length=500)


class RejectedRecord(BaseModel):
    id: str
    reasons: list[str]


class SyncResponse(BaseModel):
    accepted: list[str] = Field(default_factory=list)
    rejected: list[RejectedRecord] = Field(default_factory=list)


class FedEntry(BaseModel):
    """FED-2: one noisy count a simulated device reports."""

    key: str = Field(min_length=1, max_length=100)
    kind: str = Field(default="field", max_length=40)
    count: int = Field(default=0, ge=0, le=100_000)


class FedReport(BaseModel):
    device_id: str = Field(min_length=1, max_length=100)
    epsilon: float = Field(default=1.0, gt=0, le=100)
    entries: list[FedEntry] = Field(default_factory=list, max_length=100)


class FedReportAck(BaseModel):
    accepted: int
    device_id: str


class FedLexiconEntry(BaseModel):
    key: str
    kind: str
    devices: int
    count: int


class FedLexiconResponse(BaseModel):
    """Only entries reported by at least `k` devices are published."""

    entries: list[FedLexiconEntry] = Field(default_factory=list)
    devices: int = 0
    threshold: int = 3
    note: str = (
        "Simulated federated analytics: noisy local counts, no secure aggregation."
    )


class QualityResponse(BaseModel):
    """POL-4: estimated silent-error rate among accepted fields."""

    audits: int = 0
    audit_errors: int = 0
    estimated_error_rate: float | None = None
    wilson_low: float | None = None
    wilson_high: float | None = None
    sample_size: int = 0
    recent_sample_size: int = 0
    drift: bool = False


class AuthRegisterRequest(BaseModel):
    """POST /api/auth/register."""

    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def email_shape(cls, value: str) -> str:
        value = value.strip().lower()
        if "@" not in value or value.startswith("@") or value.endswith("@"):
            raise ValueError("must be an email address")
        return value


class AuthLoginRequest(BaseModel):
    """POST /api/auth/login."""

    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    """The account fields returned to the browser. Never the password hash."""

    id: str
    email: str
    created_at: str


class AuthResponse(BaseModel):
    """A short-lived-in-practice Bearer token and the public account."""

    token: str
    user: UserOut
    # Additive: shown once at sign-up so the worker can reset a lost password.
    # Only the hash is stored server-side.
    recovery_code: str | None = None


class AuthResetRequest(BaseModel):
    """POST /api/auth/reset. The recovery code is the proof of ownership."""

    email: str = Field(min_length=3, max_length=254)
    recovery_code: str = Field(min_length=4, max_length=20)
    new_password: str = Field(min_length=8, max_length=128)


class AuthResetResponse(BaseModel):
    """The reset account and its new, one-time recovery code."""

    user: UserOut
    recovery_code: str


class AdminSetPasswordRequest(BaseModel):
    """POST /api/admin/accounts/{id}/password. Admin-only account unlock."""

    password: str = Field(min_length=8, max_length=128)


class AdminLoginRequest(BaseModel):
    """POST /api/admin/login. Credentials live in the server environment."""

    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class AdminAuthResponse(BaseModel):
    """A one-time admin Bearer token; no worker account is created."""

    token: str
    email: str


class AdminEvent(BaseModel):
    """One non-clinical account event."""

    id: int
    kind: str
    detail: str = ""
    created_at: str


class AdminRecentEvent(AdminEvent):
    """The same event, with the account it belongs to."""

    owner_id: str
    email: str | None = None


class AdminAccount(BaseModel):
    """Account metadata and counts; never records or patient data."""

    id: str
    email: str
    created_at: str
    record_count: int = 0
    last_record_at: str | None = None
    active_sessions: int = 0
    last_session_at: str | None = None
    last_activity_at: str | None = None
    recent_events: list[AdminEvent] = Field(default_factory=list)


class AdminTotals(BaseModel):
    accounts: int = 0
    records: int = 0
    active_sessions: int = 0
    events: int = 0
    events_this_week: int = 0


class AdminOverview(BaseModel):
    """GET /api/admin/overview."""

    generated_at: str
    totals: AdminTotals
    accounts: list[AdminAccount] = Field(default_factory=list)
    recent_events: list[AdminRecentEvent] = Field(default_factory=list)


class MetricsResponse(BaseModel):
    records: int
    fields: int
    fields_auto_accepted: int
    fields_readback: int
    corrections: int
    visits_with_danger: int
    median_seconds: float | None = None
