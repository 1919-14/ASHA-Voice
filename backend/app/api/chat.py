"""POST /api/chat — the in-app helper.

Boundaries, in the order they run:

1. The last message is checked locally. Code, homework and prompt-theft requests
   are refused before a token is spent.
2. Per-client and daily caps. Over a cap the helper answers with a short wait
   message instead of calling upstream.
3. The model sees only this app's notes and the screen name — never a transcript,
   a patient name, a phone number or an RCH ID.
4. The reply is flattened to plain text and bounded. A code block is refused.

Without a key the helper answers from its own built-in text, so the button is
never a dead end.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request

from app import auth
from app.chat import (
    LANG_NAMES,
    MAX_TURNS,
    clean_reply,
    context_line,
    limit_reply,
    local_reply,
    looks_like_abuse,
    refusal,
    system_prompt,
)
from app.llm.limits import client_id, limits
from app.llm.runtime import get_chat
from app.schemas import ChatRequest, ChatResponse

router = APIRouter(tags=["chat"])


@router.post("/chat", response_model=ChatResponse)
def post_chat(
    payload: ChatRequest,
    http_request: Request,
    user: Annotated[dict | None, Depends(auth.require_user)],
) -> ChatResponse:
    turns = payload.messages[-MAX_TURNS:]
    question = next((turn.content.strip() for turn in reversed(turns) if turn.role == "user"), "")
    if not question:
        raise HTTPException(status_code=422, detail="Ask a question")

    if any(turn.role == "user" and looks_like_abuse(turn.content) for turn in turns):
        return ChatResponse(reply=refusal(payload.lang), engine="guard", llm_status="blocked")

    peer = http_request.client.host if http_request.client else None
    forwarded = http_request.headers.get("x-forwarded-for")
    blocked = limits.allow_chat(client_id(peer, forwarded))
    if blocked is not None:
        return ChatResponse(reply=limit_reply(payload.lang), engine="guard", llm_status=blocked)

    provider = get_chat()
    if provider is None:
        return ChatResponse(
            reply=local_reply(question, payload.lang), engine="rules", llm_status="disabled"
        )

    system = (
        f"{system_prompt()}\n\nCURRENT SCREEN: "
        f"{context_line(screen=payload.screen, phase=payload.phase, focus=payload.focus)}\n"
        f"REPLY LANGUAGE: {LANG_NAMES.get(payload.lang, LANG_NAMES['hinglish'])}"
    )
    messages = [
        {
            "role": turn.role,
            "content": f"<<<\n{turn.content}\n>>>" if turn.role == "user" else turn.content,
        }
        for turn in turns
    ]

    outcome = provider.reply(messages, system=system)
    if outcome.status != "ok" or not outcome.text.strip():
        return ChatResponse(
            reply=local_reply(question, payload.lang),
            engine="rules",
            llm_status=outcome.status,
        )

    return ChatResponse(
        reply=clean_reply(outcome.text, payload.lang),
        engine="groq-chat",
        llm_status="ok",
    )
