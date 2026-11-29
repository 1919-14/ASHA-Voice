"""POST /api/transcribe — optional cloud speech, only when a key exists.

Audio is read with a hard byte cap before anything is forwarded, and the recorded
clip never touches disk or a log line. Without a key the endpoint answers 503 and
the frontend keeps the browser recogniser.
"""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from app.config import MAX_AUDIO_BYTES
from app.llm.limits import client_id, limits
from app.llm.runtime import get_stt
from app.schemas import TranscribeResponse

router = APIRouter(tags=["transcribe"])

ALLOWED_TYPES = frozenset(
    {
        "audio/webm",
        "video/webm",
        "audio/ogg",
        "audio/wav",
        "audio/x-wav",
        "audio/mpeg",
        "audio/mp4",
        "audio/m4a",
        "audio/x-m4a",
    }
)


@router.post("/transcribe", response_model=TranscribeResponse)
async def post_transcribe(
    request: Request,
    audio: Annotated[UploadFile, File()],
    lang: Annotated[Literal["hi", "en", "hinglish"], Form()] = "hinglish",
) -> TranscribeResponse:
    provider = get_stt()
    if provider is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "Cloud speech is not configured on this deployment. "
                "The browser recogniser still works."
            ),
        )

    content_type = (audio.content_type or "").split(";")[0].strip().lower()
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=422, detail="Unsupported audio type")

    # Read one byte past the cap: enough to know it is too big without buffering it.
    payload = await audio.read(MAX_AUDIO_BYTES + 1)
    if len(payload) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=422, detail="Audio is larger than 10 MB")
    if not payload:
        raise HTTPException(status_code=422, detail="Audio is empty")

    forwarded = request.headers.get("x-forwarded-for")
    peer = request.client.host if request.client else None
    blocked = limits.allow_stt(client_id(peer, forwarded))
    if blocked == "daily_cap":
        raise HTTPException(
            status_code=429,
            detail=(
                "Daily transcription limit reached. "
                "Try again tomorrow or use the browser recogniser."
            ),
            headers={"Retry-After": "3600"},
        )
    if blocked is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many transcriptions. Wait a minute.",
            headers={"Retry-After": "60"},
        )

    result = provider.transcribe(
        payload,
        filename=audio.filename or "note.webm",
        content_type=content_type,
        lang=lang,
    )

    if result.status == "rate_limited":
        raise HTTPException(
            status_code=429,
            detail="The speech service is rate limited. Try again shortly.",
            headers={"Retry-After": "30"},
        )
    if result.status != "ok" or not result.text:
        # Never surface an upstream body: it can echo request details.
        raise HTTPException(
            status_code=502,
            detail="Could not transcribe that audio. Try the browser recogniser.",
        )

    return TranscribeResponse(
        text=result.text,
        language=result.language,
        asr_confidence=result.confidence,
        engine="groq-whisper",
    )
