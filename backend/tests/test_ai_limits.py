"""Capabilities, cloud transcription and the protections around the key.

The live Space will hold a key, so these tests are about what a stranger can make
the deployment do: a bounded number of calls, and never a glimpse of the key.
"""

from __future__ import annotations

import logging

import pytest
from fastapi.testclient import TestClient

from app.api import extract as extract_api
from app.api import transcribe as transcribe_api
from app.llm.limits import client_id, limits
from app.llm.provider import LlmOutcome, Transcription
from app.main import create_app

client = TestClient(create_app())
KEY = "fake-key-do-not-print-9x7"

TODAY = "2026-11-29"
BODY = {
    "transcript": "Sunita, saat mahine, BP ek sau pachaas by ek sau",
    "lang": "hinglish",
    "today": TODAY,
}


@pytest.fixture(autouse=True)
def clean_limits():
    saved = (
        limits.llm_per_minute,
        limits.stt_per_minute,
        limits.llm_daily_cap,
        limits.stt_daily_cap,
    )
    limits.reset()
    yield
    limits.reset()
    (
        limits.llm_per_minute,
        limits.stt_per_minute,
        limits.llm_daily_cap,
        limits.stt_daily_cap,
    ) = saved


class FakeLlm:
    name = "fake"

    def extract(self, transcript: str, *, today, lang) -> LlmOutcome:
        return LlmOutcome({"bp": {"sys": 150, "dia": 100}}, "ok")


class RaisingLlm:
    name = "fake"

    def extract(self, transcript: str, *, today, lang) -> LlmOutcome:
        raise RuntimeError(f"upstream said the key is {KEY}")


class FakeStt:
    name = "fake"

    def __init__(self, status: str = "ok") -> None:
        self.status = status

    def transcribe(self, audio, *, filename, content_type, lang) -> Transcription:
        if self.status != "ok":
            return Transcription("", None, None, status=self.status)
        return Transcription("ram ka bp 120 by 80", "hi", 0.91)


class TestCapabilities:
    def test_no_key_reports_both_off(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("GROQ_API_KEY", raising=False)
        payload = client.get("/api/capabilities").json()
        assert payload["llm"] is False
        assert payload["stt"] is False
        assert payload["llm_model"]
        assert payload["stt_model"]

    def test_key_turns_both_on_without_echoing_it(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("GROQ_API_KEY", KEY)
        monkeypatch.delenv("AI_ASSIST", raising=False)
        response = client.get("/api/capabilities")
        assert response.json()["llm"] is True
        assert response.json()["stt"] is True
        assert KEY not in response.text

    def test_kill_switch_overrides_a_key(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("GROQ_API_KEY", KEY)
        monkeypatch.setenv("AI_ASSIST", "off")
        payload = client.get("/api/capabilities").json()
        assert payload["llm"] is False
        assert payload["stt"] is False


class TestExtractLimits:
    def test_over_the_per_minute_limit_falls_back_to_rules(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(extract_api, "get_llm", lambda: FakeLlm())
        limits.llm_per_minute = 2

        first = client.post("/api/extract", json=BODY).json()
        second = client.post("/api/extract", json=BODY).json()
        third = client.post("/api/extract", json=BODY).json()

        assert first["meta"]["llm_status"] == "ok"
        assert second["meta"]["llm_status"] == "ok"
        assert third["meta"]["llm_status"] == "rate_limited_local"
        assert third["meta"]["engine"] == "rules"
        assert third["fields"], "the visit must still produce fields"

    def test_daily_cap_falls_back_to_rules(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(extract_api, "get_llm", lambda: FakeLlm())
        limits.llm_daily_cap = 0
        payload = client.post("/api/extract", json=BODY).json()
        assert payload["meta"]["llm_status"] == "daily_cap"
        assert payload["meta"]["engine"] == "rules"

    def test_client_id_prefers_the_first_forwarded_address(self) -> None:
        assert client_id("10.0.0.1", "203.0.113.9, 10.0.0.1") == "203.0.113.9"
        assert client_id("10.0.0.1", None) == "10.0.0.1"
        assert client_id(None, None) == "unknown"


class TestTranscribe:
    def test_without_a_key_it_is_unavailable(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("GROQ_API_KEY", raising=False)
        response = client.post(
            "/api/transcribe",
            files={"audio": ("note.webm", b"not really audio", "audio/webm")},
            data={"lang": "hi"},
        )
        assert response.status_code == 503

    def test_a_recording_is_transcribed(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(transcribe_api, "get_stt", lambda: FakeStt())
        response = client.post(
            "/api/transcribe",
            files={"audio": ("note.webm", b"audio-bytes", "audio/webm")},
            data={"lang": "hi"},
        )
        assert response.status_code == 200
        payload = response.json()
        assert payload == {
            "text": "ram ka bp 120 by 80",
            "language": "hi",
            "asr_confidence": 0.91,
            "engine": "groq-whisper",
            "name_check": None,
        }

    def test_two_engines_that_agree_on_the_name_keep_going(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(transcribe_api, "get_stt", lambda: FakeStt())
        response = client.post(
            "/api/transcribe",
            files={"audio": ("note.webm", b"audio-bytes", "audio/webm")},
            data={"lang": "hi", "text": "ram ka bp 120 by 80"},
        )
        assert response.status_code == 200
        payload = response.json()
        assert payload["name_check"] == {
            "browser_name": "Ram",
            "whisper_name": "Ram",
            "agree": True,
        }

    def test_a_different_name_is_reported_with_both_readings(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(transcribe_api, "get_stt", lambda: FakeStt())
        response = client.post(
            "/api/transcribe",
            files={"audio": ("note.webm", b"audio-bytes", "audio/webm")},
            data={"lang": "hi", "text": "ravi ka bp 120 by 80"},
        )
        assert response.status_code == 200
        payload = response.json()
        assert payload["name_check"] == {
            "browser_name": "Ravi",
            "whisper_name": "Ram",
            "agree": False,
        }

    def test_a_honorific_after_the_same_name_is_not_a_disagreement(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(transcribe_api, "get_stt", lambda: FakeStt())
        response = client.post(
            "/api/transcribe",
            files={"audio": ("note.webm", b"audio-bytes", "audio/webm")},
            data={"lang": "hi", "text": "ram ji ka bp 120 by 80"},
        )
        assert response.status_code == 200
        assert response.json()["name_check"]["agree"] is True

    def test_unsupported_type_is_422(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(transcribe_api, "get_stt", lambda: FakeStt())
        response = client.post(
            "/api/transcribe",
            files={"audio": ("note.txt", b"hello", "text/plain")},
        )
        assert response.status_code == 422

    def test_oversize_audio_is_422(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(transcribe_api, "get_stt", lambda: FakeStt())
        response = client.post(
            "/api/transcribe",
            files={"audio": ("note.webm", b"x" * (10 * 1024 * 1024 + 1), "audio/webm")},
        )
        assert response.status_code == 422

    def test_empty_audio_is_422(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(transcribe_api, "get_stt", lambda: FakeStt())
        response = client.post(
            "/api/transcribe",
            files={"audio": ("note.webm", b"", "audio/webm")},
        )
        assert response.status_code == 422

    def test_per_minute_limit_is_429_with_retry_after(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(transcribe_api, "get_stt", lambda: FakeStt())
        limits.stt_per_minute = 1

        first = client.post(
            "/api/transcribe",
            files={"audio": ("a.webm", b"audio", "audio/webm")},
        )
        second = client.post(
            "/api/transcribe",
            files={"audio": ("a.webm", b"audio", "audio/webm")},
        )
        assert first.status_code == 200
        assert second.status_code == 429
        assert second.headers["retry-after"] == "60"

    def test_daily_cap_is_429(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(transcribe_api, "get_stt", lambda: FakeStt())
        limits.stt_daily_cap = 0
        response = client.post(
            "/api/transcribe",
            files={"audio": ("a.webm", b"audio", "audio/webm")},
        )
        assert response.status_code == 429

    def test_upstream_failure_is_a_generic_502(
        self, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
    ) -> None:
        monkeypatch.setattr(transcribe_api, "get_stt", lambda: FakeStt("error"))
        caplog.set_level(logging.DEBUG)
        response = client.post(
            "/api/transcribe",
            files={"audio": ("a.webm", b"audio", "audio/webm")},
        )
        assert response.status_code == 502
        assert KEY not in response.text
        assert KEY not in caplog.text


class TestKeyHygiene:
    def test_a_failing_provider_cannot_leak_the_key(
        self, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
    ) -> None:
        monkeypatch.setenv("GROQ_API_KEY", KEY)
        monkeypatch.setattr(extract_api, "get_llm", lambda: RaisingLlm())
        caplog.set_level(logging.DEBUG)

        response = client.post("/api/extract", json=BODY)
        assert response.status_code == 200
        assert response.json()["meta"]["llm_status"] == "error"
        assert KEY not in response.text
        assert KEY not in caplog.text

    def test_no_response_contains_the_key(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("GROQ_API_KEY", KEY)
        for path in ("/api/capabilities", "/api/health"):
            assert KEY not in client.get(path).text
