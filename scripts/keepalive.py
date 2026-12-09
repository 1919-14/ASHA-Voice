"""Hold both Spaces awake and record how long they take to answer.

A health ping proves a container lives. The GLiNER Space also needs `/warm`,
because the weights are what make the first real request slow, not the process.

Usage:
    python scripts/keepalive.py            # report only
    python scripts/keepalive.py --check    # exit 1 if anything failed

Environment:
    GLINER_API_KEY   required for the GLiNER Space
    ASHA_SPACE_URL   default https://vssksn-asha-voice.hf.space
    GLINER_SPACE_URL default https://vssksn-asha-voice-gliner.hf.space
"""

from __future__ import annotations

import json
import os
import sys
import time

import httpx

ASHA_URL = os.getenv("ASHA_SPACE_URL", "https://vssksn-asha-voice.hf.space").rstrip("/")
GLINER_URL = os.getenv(
    "GLINER_SPACE_URL", "https://vssksn-asha-voice-gliner.hf.space"
).rstrip("/")
KEY = os.getenv("GLINER_API_KEY", "").strip()
TIMEOUT = 60.0


def check(client: httpx.Client, name: str, method: str, url: str, headers: dict | None = None) -> dict:
    started = time.perf_counter()
    try:
        response = client.request(method, url, headers=headers or {}, timeout=TIMEOUT)
        elapsed = round((time.perf_counter() - started) * 1000, 1)
        body: dict = {}
        try:
            body = response.json()
        except ValueError:
            body = {}
        ok = response.status_code == 200
        return {
            "space": name,
            "ok": ok,
            "status": response.status_code,
            "latency_ms": elapsed,
            "model_loaded": body.get("model_loaded"),
            "version": body.get("version") or body.get("model"),
        }
    except Exception as error:  # noqa: BLE001 - a dead Space is the report
        return {
            "space": name,
            "ok": False,
            "status": None,
            "latency_ms": round((time.perf_counter() - started) * 1000, 1),
            "error": f"{type(error).__name__}: {error}",
        }


def main() -> int:
    if not KEY:
        print(json.dumps({"skipped": "GLINER_API_KEY is not set"}))
        return 0

    with httpx.Client() as client:
        rows = [
            check(client, "asha-voice", "GET", f"{ASHA_URL}/api/health"),
            check(
                client,
                "asha-voice-gliner",
                "POST",
                f"{GLINER_URL}/warm",
                {"X-API-Key": KEY},
            ),
        ]

    for row in rows:
        print(json.dumps(row))

    failed = [row for row in rows if not row["ok"]]
    if failed and "--check" in sys.argv:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
