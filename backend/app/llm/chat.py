"""Groq chat client for the in-app helper.

One POST to /chat/completions with a fixed system prompt. The key is read from
the environment when the provider is built and is never logged; every failure
maps onto our own status values, and the upstream body is never inspected.
"""

from __future__ import annotations

import httpx

from app.config import CHAT_TIMEOUT_SECONDS, chat_model, groq_base_url, groq_chat_api_key
from app.llm.groq import _status_for
from app.llm.provider import ChatOutcome

# A short answer is the product decision: the helper explains one thing at a time.
MAX_TOKENS = 500


class GroqChatProvider:
    name = "groq-chat"

    def __init__(
        self,
        api_key: str | None = None,
        *,
        model: str | None = None,
        base_url: str | None = None,
        timeout: float = CHAT_TIMEOUT_SECONDS,
        client: httpx.Client | None = None,
    ) -> None:
        self._api_key = api_key if api_key is not None else groq_chat_api_key()
        self._model = model or chat_model()
        self._base_url = (base_url or groq_base_url()).rstrip("/")
        self._timeout = timeout
        self._client = client

    def reply(self, messages: list[dict[str, str]], *, system: str) -> ChatOutcome:
        body = {
            "model": self._model,
            "temperature": 0.2,
            "max_tokens": MAX_TOKENS,
            "messages": [{"role": "system", "content": system}, *messages],
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }

        try:
            if self._client is not None:
                response = self._client.post(
                    f"{self._base_url}/chat/completions",
                    headers=headers,
                    json=body,
                    timeout=self._timeout,
                )
                response.raise_for_status()
            else:
                with httpx.Client(timeout=self._timeout) as client:
                    response = client.post(
                        f"{self._base_url}/chat/completions",
                        headers=headers,
                        json=body,
                        timeout=self._timeout,
                    )
                    response.raise_for_status()
        except Exception as error:  # noqa: BLE001 - mapped, never re-raised
            return ChatOutcome("", _status_for(error))

        try:
            payload = response.json()
            content = payload["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError):
            return ChatOutcome("", "invalid_output")

        if not isinstance(content, str) or not content.strip():
            return ChatOutcome("", "invalid_output")
        return ChatOutcome(content.strip(), "ok")
