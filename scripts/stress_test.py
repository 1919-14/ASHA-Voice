#!/usr/bin/env python3
"""Stress and negative-test the ASHA-Voice API.

Runs without third-party packages. By default it starts a fresh uvicorn server on a
random local port with a temporary SQLite database, runs the suite, then shuts it down.
Use `--url` to point at an already-running server instead.

    python scripts/stress_test.py
    python scripts/stress_test.py --url http://127.0.0.1:8000 --requests 400

Exit code is 1 if an unexpected 5xx, transport error, or invariant failure occurs.
Warnings (accepted unexpectedly large inputs) are reported but do not fail the run,
because they are capacity findings rather than crashes.
"""

from __future__ import annotations

import argparse
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
LATENCIES: list[float] = []


def call(
    base: str,
    method: str,
    path: str,
    payload: Any | None = None,
    *,
    raw: bytes | None = None,
    timeout: float = 20.0,
) -> tuple[int, Any, float]:
    """Return status, parsed body (or raw text), and latency seconds."""
    started = time.perf_counter()
    data = raw
    headers = {"Accept": "application/json"}
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    elif raw is not None:
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(base + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            body = response.read()
            status = response.status
    except urllib.error.HTTPError as error:
        status = error.code
        try:
            body = error.read()
        except Exception:  # noqa: BLE001 - a hanging error body is itself a finding
            body = b""
    except Exception as error:  # noqa: BLE001 - report transport failures, don't hide them
        return 0, f"{type(error).__name__}: {error}", time.perf_counter() - started

    elapsed = time.perf_counter() - started
    LATENCIES.append(elapsed)
    try:
        parsed = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        parsed = body.decode("utf-8", errors="replace")[:400]
    return status, parsed, elapsed


def wait_ready(base: str, timeout: float = 20.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        status, body, _ = call(base, "GET", "/api/health", timeout=2)
        if status == 200:
            return
        time.sleep(0.2)
    raise RuntimeError(f"server did not become healthy: {body}")


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def spawn_server() -> tuple[subprocess.Popen[str], str, Path]:
    port = free_port()
    base = f"http://127.0.0.1:{port}"
    database = Path(tempfile.gettempdir()) / f"asha-stress-{os.getpid()}.db"
    if database.exists():
        database.unlink()
    env = os.environ.copy()
    env["ASHA_DB_PATH"] = str(database)
    env["PYTHONIOENCODING"] = "utf-8"
    process = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
            "--log-level",
            "warning",
        ],
        cwd=ROOT / "backend",
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    try:
        wait_ready(base)
    except Exception:
        process.terminate()
        output = process.communicate(timeout=5)[0]
        raise RuntimeError(f"failed to start server:\n{output}") from None
    return process, base, database


def percentile(values: list[float], fraction: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, int(round((len(ordered) - 1) * fraction)))
    return ordered[index]


def record(record_id: str, transcript: str = "Sunita ko bukhar hai.") -> dict[str, Any]:
    return {
        "id": record_id,
        "saved_at": "2026-12-07T02:00:00+00:00",
        "visit_kind": "general",
        "transcript": transcript,
        "lang": "hinglish",
        "noise_level": "low",
        "asr_confidence": 0.85,
        "fields": [
            {
                "name": "name",
                "value": "Sunita",
                "display": "Sunita",
                "status": "green",
                "corrected": False,
            }
        ],
        "skipped": [],
        "conditions_active": [],
        "stats": {"audits": 0, "audit_errors": 0},
        "corrections": 0,
        "readbacks": 1,
        "alerts": [],
        "duration_ms": 1200,
        "summary": "Stress fixture",
    }


def negative_cases(base: str) -> tuple[list[dict[str, Any]], list[str]]:
    results: list[dict[str, Any]] = []
    warnings: list[str] = []

    def check(
        name: str,
        method: str,
        path: str,
        expected: set[int],
        payload: Any | None = None,
        *,
        raw: bytes | None = None,
    ) -> None:
        status, body, elapsed = call(base, method, path, payload, raw=raw)
        passed = status in expected
        results.append(
            {
                "case": name,
                "status": status,
                "expected": sorted(expected),
                "pass": passed,
                "ms": round(elapsed * 1000, 1),
            }
        )
        if status >= 500:
            warnings.append(f"5xx from {name}: {status} {str(body)[:200]}")

    check("invalid JSON", "POST", "/api/extract", {422}, raw=b"{")
    check("empty body", "POST", "/api/extract", {422}, raw=b"")
    check("null body", "POST", "/api/extract", {422}, raw=b"null")
    check("array body", "POST", "/api/extract", {422}, raw=b"[]")
    check("missing transcript", "POST", "/api/extract", {422}, payload={})
    check("blank transcript", "POST", "/api/extract", {422}, payload={"transcript": "   "})
    check("transcript wrong type", "POST", "/api/extract", {422}, payload={"transcript": 42})
    check("transcript over 2000", "POST", "/api/extract", {422}, payload={"transcript": "x" * 2001})
    check("transcript at 2000", "POST", "/api/extract", {200}, payload={"transcript": "x" * 2000})
    check("asr below range", "POST", "/api/extract", {422}, payload={"transcript": "bukhar", "asr_confidence": -0.1})
    check("asr above range", "POST", "/api/extract", {422}, payload={"transcript": "bukhar", "asr_confidence": 1.1})
    check("asr NaN", "POST", "/api/extract", {422}, raw=b'{"transcript":"bukhar","asr_confidence":NaN}')
    check("bad lang", "POST", "/api/extract", {422}, payload={"transcript": "bukhar", "lang": "fr"})
    check("bad noise", "POST", "/api/extract", {422}, payload={"transcript": "bukhar", "noise_level": "loud"})
    check("bad date", "POST", "/api/extract", {422}, payload={"transcript": "bukhar", "today": "2026-13-01"})
    check(
        "too many alternatives",
        "POST",
        "/api/extract",
        {422},
        payload={"transcript": "bukhar", "alternatives": [{"text": str(i)} for i in range(4)]},
    )
    check("null byte in transcript", "POST", "/api/extract", {200}, payload={"transcript": "Sunita\u0000 bukhar"})
    check("emoji/rtl transcript", "POST", "/api/extract", {200}, payload={"transcript": "Sunita 😀 बुखार مرحبا"})
    check("answer empty", "POST", "/api/answer", {422}, payload={"field": "bp", "utterance": ""})
    check("answer over 1000", "POST", "/api/answer", {422}, payload={"field": "bp", "utterance": "x" * 1001})
    check("answer field too long", "POST", "/api/answer", {422}, payload={"field": "x" * 41, "utterance": "120/80"})
    check("answer unknown field", "POST", "/api/answer", {200}, payload={"field": "blood_lactate", "utterance": "7"})
    check("answer bad lang", "POST", "/api/answer", {422}, payload={"field": "bp", "utterance": "120/80", "lang": "fr"})
    check("danger fields wrong type", "POST", "/api/danger", {422}, payload={"fields": ["bp"]})
    check("danger NaN", "POST", "/api/danger", {422}, payload={"fields": {"bp": {"sys": float("nan")}}})
    check("summary transcript over 1000", "POST", "/api/summarize", {422}, payload={"transcript": "x" * 1001})
    check("summary NaN", "POST", "/api/summarize", {422}, payload={"fields": {"weight_kg": float("inf")}})
    check(
        "answer NaN current value",
        "POST",
        "/api/answer",
        {422},
        payload={"field": "bp", "current_value": {"sys": float("nan")}, "utterance": "120"},
    )
    check("record id over 100", "POST", "/api/records", {422}, payload=record("x" * 101))
    check("record bad timestamp", "POST", "/api/records", {422}, payload={**record("bad-time"), "saved_at": "yesterday"})
    check("record negative corrections", "POST", "/api/records", {422}, payload={**record("neg"), "corrections": -1})
    check("record NaN confidence", "POST", "/api/records", {422}, payload={**record("nan-conf"), "asr_confidence": float("nan")})
    check(
        "record NaN field value",
        "POST",
        "/api/records",
        {422},
        payload={
            **record("nan-value"),
            "fields": [{"name": "bp", "value": {"sys": float("nan")}, "display": "—"}],
        },
    )
    check("sync batch over 500", "POST", "/api/records/sync", {422}, payload={"records": [record(f"s{i}") for i in range(501)]})
    check(
        "sync one invalid item",
        "POST",
        "/api/records/sync",
        {200},
        payload={"records": [{"id": "bad", "saved_at": "not-a-date"}]},
    )
    check("fed negative count", "POST", "/api/fed/report", {422}, payload={"device_id": "d", "entries": [{"key": "bp", "count": -1}]})
    check("fed too many entries", "POST", "/api/fed/report", {422}, payload={"device_id": "d", "entries": [{"key": str(i), "count": 1} for i in range(101)]})
    check("fed epsilon zero", "POST", "/api/fed/report", {422}, payload={"device_id": "d", "epsilon": 0, "entries": []})
    check("fed k too small", "GET", "/api/fed/lexicon?k=1", {422})
    check("fed k too large", "GET", "/api/fed/lexicon?k=11", {422})
    check("unknown API route", "GET", "/api/does-not-exist", {404})
    check("wrong method", "DELETE", "/api/health", {405})

    # A 100 KB transcript is accepted by the record schema. This is a capacity
    # warning, not a crash: the browser's normal transcript limit is 2,000 chars.
    huge = record("huge-record", "x" * 100_000)
    status, body, _ = call(base, "POST", "/api/records", huge)
    if status == 200:
        warnings.append("record sync accepts a 100 KB transcript (no RecordIn transcript cap)")
    else:
        results.append({"case": "100 KB record", "status": status, "expected": [200], "pass": False, "ms": 0})

    return results, warnings


def load_suite(base: str, requests: int, concurrency: int) -> dict[str, Any]:
    notes = [
        "Sunita ko sugar 250, BP 140/100 aur bukhar 120 degree hai, gaon Rampur.",
        "Meena ka bachcha, das din ka, doodh nahi pee raha, bukhar hai.",
        "Kavita, chhe mahine, BP ek sau bees by assi, weight pachpan kilo.",
        "Ramesh bhai ki wife ka BP 130 by 90 hai.",
        "Sunita ko heart rate 112, oxygen 94, saans ki gati 24 hai.",
    ]
    calls: list[tuple[str, str, Any]] = []
    for index in range(requests):
        bucket = index % 10
        if bucket < 6:
            calls.append(("POST", "/api/extract", {"transcript": notes[index % len(notes)], "asr_confidence": 0.85}))
        elif bucket == 6:
            calls.append(("POST", "/api/answer", {"field": "temp_c", "utterance": "102", "lang": "hinglish"}))
        elif bucket == 7:
            calls.append(("GET", "/api/metrics", None))
        elif bucket == 8:
            calls.append(("GET", "/api/quality", None))
        else:
            calls.append(("GET", "/api/fed/lexicon", None))

    started = time.perf_counter()
    failures: list[dict[str, Any]] = []

    def one(item: tuple[str, str, Any]) -> tuple[int, float]:
        method, path, payload = item
        status, body, elapsed = call(base, method, path, payload)
        if status != 200:
            failures.append({"path": path, "status": status, "body": str(body)[:200]})
        return status, elapsed

    latencies: list[float] = []
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        futures = [pool.submit(one, item) for item in calls]
        for future in as_completed(futures):
            _, elapsed = future.result()
            latencies.append(elapsed)
    duration = time.perf_counter() - started

    return {
        "requests": requests,
        "concurrency": concurrency,
        "duration_s": round(duration, 2),
        "rps": round(requests / duration, 1) if duration else 0,
        "errors": len(failures),
        "error_examples": failures[:5],
        "p50_ms": round(percentile(latencies, 0.50) * 1000, 1),
        "p95_ms": round(percentile(latencies, 0.95) * 1000, 1),
        "p99_ms": round(percentile(latencies, 0.99) * 1000, 1),
        "max_ms": round(max(latencies) * 1000, 1) if latencies else 0,
    }


def invariant_suite(base: str, concurrency: int = 32) -> dict[str, Any]:
    checks: dict[str, Any] = {}

    exact = "Sunita ko sugar 250, BP 140/100 aur bukhar 120 degree hai, gaon Rampur."

    def extract_once(_: int) -> tuple[int, dict[str, Any] | str]:
        status, body, _ = call(base, "POST", "/api/extract", {"transcript": exact, "asr_confidence": 0.9})
        return status, body

    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        results = list(pool.map(extract_once, range(concurrency)))
    ok = 0
    for status, body in results:
        if status == 200 and isinstance(body, dict):
            fields = {field["name"]: field for field in body.get("fields", [])}
            temperature = fields.get("temp_c", {})
            if temperature.get("value") == 120 and temperature.get("status") == "red":
                ok += 1
    checks["parallel_extraction"] = {
        "requests": concurrency,
        "200_with_temp_red_at_120": ok,
        "pass": ok == concurrency,
    }

    record_id = "stress-idempotency-1"
    payload = {"records": [record(record_id)]}
    before = call(base, "GET", "/api/records", None)[1]
    before_count = before.get("count", 0) if isinstance(before, dict) else 0

    def sync_once(_: int) -> int:
        status, _, _ = call(base, "POST", "/api/records/sync", payload)
        return status

    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        statuses = list(pool.map(sync_once, range(concurrency)))
    after = call(base, "GET", "/api/records", None)[1]
    after_count = after.get("count", 0) if isinstance(after, dict) else 0
    checks["parallel_same_record"] = {
        "requests": concurrency,
        "all_200": all(status == 200 for status in statuses),
        "records_added": after_count - before_count,
        "pass": all(status == 200 for status in statuses) and after_count - before_count == 1,
    }

    before_unique = after_count

    def sync_unique(index: int) -> int:
        status, _, _ = call(
            base,
            "POST",
            "/api/records/sync",
            {"records": [record(f"stress-unique-{index}")]},
        )
        return status

    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        unique_statuses = list(pool.map(sync_unique, range(concurrency)))
    unique_after = call(base, "GET", "/api/records", None)[1]
    unique_count = unique_after.get("count", 0) if isinstance(unique_after, dict) else 0
    checks["parallel_unique_records"] = {
        "requests": concurrency,
        "all_200": all(status == 200 for status in unique_statuses),
        "records_added": unique_count - before_unique,
        "pass": all(status == 200 for status in unique_statuses)
        and unique_count - before_unique == concurrency,
    }

    return checks


def volume_suite(base: str, total: int = 500, batch: int = 100) -> dict[str, Any]:
    # `/api/records` is deliberately capped at the newest 200; metrics is the
    # total-count view, so use it for the volume assertion.
    before = call(base, "GET", "/api/metrics", None, timeout=30)[1]
    before_count = before.get("records", 0) if isinstance(before, dict) else 0
    statuses: list[int] = []
    started = time.perf_counter()
    for start in range(0, total, batch):
        payload = {
            "records": [record(f"stress-volume-{index}") for index in range(start, start + batch)]
        }
        status, _, _ = call(base, "POST", "/api/records/sync", payload, timeout=30)
        statuses.append(status)
    write_seconds = time.perf_counter() - started

    metrics_start = time.perf_counter()
    status, metrics, _ = call(base, "GET", "/api/metrics", None, timeout=30)
    metrics_seconds = time.perf_counter() - metrics_start
    after_count = metrics.get("records", 0) if isinstance(metrics, dict) else 0
    return {
        "records_written": total,
        "batches": len(statuses),
        "all_batches_200": all(code == 200 for code in statuses),
        "records_added": after_count - before_count,
        "write_s": round(write_seconds, 2),
        "metrics_status": status,
        "metrics_s": round(metrics_seconds, 3),
        "metrics_records": metrics.get("records") if isinstance(metrics, dict) else None,
        "pass": all(code == 200 for code in statuses)
        and after_count - before_count == total
        and status == 200,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", help="existing API base URL (default: spawn a clean local server)")
    parser.add_argument("--requests", type=int, default=400)
    parser.add_argument("--concurrency", type=int, default=24)
    parser.add_argument("--json-out", type=Path)
    args = parser.parse_args()

    process: subprocess.Popen[str] | None = None
    database: Path | None = None
    if args.url:
        base = args.url.rstrip("/")
        wait_ready(base)
    else:
        process, base, database = spawn_server()

    try:
        health = call(base, "GET", "/api/health", None)
        negative, warnings = negative_cases(base)
        load = load_suite(base, args.requests, args.concurrency)
        invariants = invariant_suite(base)
        volume = volume_suite(base)
        final_health = call(base, "GET", "/api/health", None)

        unexpected_5xx = [item for item in negative if item["status"] >= 500]
        failed_negative = [item for item in negative if not item["pass"]]
        invariant_failed = [name for name, value in invariants.items() if not value["pass"]]

        report = {
            "base": base,
            "health_initial": health[0],
            "health_final": final_health[0],
            "negative_cases": len(negative),
            "negative_failed": len(failed_negative),
            "unexpected_5xx": len(unexpected_5xx),
            "load": load,
            "invariants": invariants,
            "volume": volume,
            "warnings": warnings,
            "failures": failed_negative,
        }

        print(json.dumps(report, indent=2, ensure_ascii=False))
        if args.json_out:
            args.json_out.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

        bad = (
            failed_negative
            or unexpected_5xx
            or invariant_failed
            or not volume["pass"]
            or load["errors"] > 0
            or health[0] != 200
            or final_health[0] != 200
        )
        return 1 if bad else 0
    finally:
        if process is not None:
            process.terminate()
            try:
                process.communicate(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
        if database is not None and database.exists():
            database.unlink()


if __name__ == "__main__":
    raise SystemExit(main())
