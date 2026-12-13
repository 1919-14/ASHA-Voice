"""POST /api/transcribe — optional cloud speech, only when a key exists.

Audio is read with a hard byte cap before anything is forwarded, and the recorded
clip never touches disk or a log line. Without a key the endpoint answers 503 and
the frontend keeps the browser recogniser.
"""

from __future__ import annotations

import re
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from app.config import MAX_AUDIO_BYTES
from app.llm.limits import client_id, limits
from app.llm.runtime import get_stt
from app.nlp import honorifics
from app.nlp.extractor import person_name
from app.schemas import NameCheck, TranscribeResponse

router = APIRouter(tags=["transcribe"])

# Letters only: a name is compared as words, never as digits or punctuation.
NAME_WORD_RE = re.compile(r"[^\W\d_]+", re.UNICODE)


def _name_key(name: str | None) -> frozenset[str]:
    if not name:
        return frozenset()
    return frozenset(
        word
        for word in NAME_WORD_RE.findall(name.casefold())
        if not honorifics.is_title(word)
    )


def _names_agree(browser: str | None, whisper: str | None) -> bool:
    """True unless both engines named someone and the names differ.

    "Sunita" and "Sunita Devi" are the same person, so one set of words containing
    the other counts as agreement. A missing name on either side is no signal.
    """
    left, right = _name_key(browser), _name_key(whisper)
    if not left or not right:
        return True
    return left <= right or right <= left


def _name_check(browser_text: str | None, whisper_text: str) -> NameCheck | None:
    if browser_text is None or not browser_text.strip():
        return None
    browser = person_name(browser_text)
    whisper = person_name(whisper_text)
    return NameCheck(
        browser_name=browser,
        whisper_name=whisper,
        agree=_names_agree(browser, whisper),
    )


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
    text: Annotated[str | None, Form(max_length=1000)] = None,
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
        name_check=_name_check(text, result.text),
    )
