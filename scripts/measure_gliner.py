"""Measure the deployed GLiNER Space: load time, warm latency, concurrency, RSS.

The number that matters is measured on the Space's own hardware (CPU Basic, two
vCPUs), not on a laptop or a Colab VM. Text is never logged; only timings are.

Usage:
    GLINER_API_KEY=... python scripts/measure_gliner.py

Optional: GLINER_URL (default https://vssksn-asha-voice-gliner.hf.space).
"""

from __future__ import annotations

import json
import os
import statistics
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import httpx

URL = os.getenv("GLINER_URL", "https://vssksn-asha-voice-gliner.hf.space").rstrip("/")
KEY = os.getenv("GLINER_API_KEY", "").strip()

# Realistic visit sentences: conditions, procedures, medicines, noise, Devanagari.
UTTERANCES = [
    "mujhe thyroid hai 12.5 aur sugar 205 hai",
    "meri enjio plasty hui hai aur mera naam sunita hai",
    "unhe malaria aur asthma hai",
    "mujhe heart desease hai, dil ki bimari",
    "meri kidney kharab hai",
    "unhe TB hai aur gathiya hai",
    "khoon ki kami hai",
    "mummy ko cancer hai",
    "use mirgi hai",
    "unhe typhoid hai",
    "mujhe sugar hai aur BP bhi hai",
    "meri heart transplant hui hai",
    "unhe dialysis chal rahi hai",
    "mera c-section hua tha",
    "unhe metformin aur insulin chal rahi hai",
    "mera naam sunita devi hai aur thyroid hai",
    "mujhe dama hai",
    "unhe bypass hua hai",
    "मुझे थायरॉइड है और मेरा नाम सुनीता है",
    "मुझे मलेरिया है",
    "meri stent lagi hai",
    "unhe aspirin aur statin chal rahi hai",
    "mujhe heart attack aaya tha pehle",
    "unhe anemia hai",
    "mera operation hua tha",
    "unhe levothyroxine chal rahi hai",
    "mujhe lakwa hua tha",
    "unhe kidney ka problem hai",
    "mujhe BP ki dawa chalti hai",
    "sunita ko bukhar aur khansi hai",
]


def _headers() -> dict[str, str]:
    return {"X-API-Key": KEY}


def health(client: httpx.Client) -> dict[str, object]:
    return client.get(f"{URL}/health", timeout=30).json()


def time_extract(client: httpx.Client, text: str) -> tuple[float, float]:
    started = time.perf_counter()
    response = client.post(f"{URL}/extract", json={"text": text}, headers=_headers(), timeout=30)
    response.raise_for_status()
    wall_ms = (time.perf_counter() - started) * 1000
    return wall_ms, float(response.json().get("latency_ms", 0.0))


def pct(values: list[float], fraction: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, int(round(fraction * (len(ordered) - 1))))
    return ordered[index]


def main() -> int:
    if not KEY:
        print("GLINER_API_KEY is required", file=sys.stderr)
        return 2

    with httpx.Client() as client:
        info = health(client)
        print(f"space: {URL}")
        print(
            f"model: {info.get('model')} loaded={info.get('model_loaded')} "
            f"load_seconds={info.get('load_seconds')} threads={info.get('threads')} "
            f"max_rss_mb={info.get('max_rss_mb')}"
        )
        if not info.get("model_loaded"):
            print("model is not loaded yet; refusing to report a cold number", file=sys.stderr)
            return 3

        warm = client.post(f"{URL}/warm", headers=_headers(), timeout=60)
        warm.raise_for_status()
        print(f"warm: {json.dumps(warm.json())}")

        wall: list[float] = []
        server: list[float] = []
        for text in UTTERANCES:
            wall_ms, server_ms = time_extract(client, text)
            wall.append(wall_ms)
            server.append(server_ms)

        def one(_: int) -> tuple[float, float]:
            return time_extract(client, "unhe malaria aur thyroid hai")

        with ThreadPoolExecutor(max_workers=3) as pool:
            concurrent = list(pool.map(one, range(9)))

    concurrent_wall = [item[0] for item in concurrent]
    concurrent_server = [item[1] for item in concurrent]
    row = {
        "n_sequential": len(wall),
        "first_request_wall_ms": round(wall[0], 1),
        "warm_wall_p50_ms": round(statistics.median(wall[1:]), 1),
        "warm_wall_p95_ms": round(pct(wall[1:], 0.95), 1),
        "warm_server_p50_ms": round(statistics.median(server[1:]), 1),
        "warm_server_p95_ms": round(pct(server[1:], 0.95), 1),
        "concurrent3_wall_p95_ms": round(pct(concurrent_wall, 0.95), 1),
        "concurrent3_server_p50_ms": round(statistics.median(concurrent_server), 1),
        "load_seconds": info.get("load_seconds"),
        "max_rss_mb": info.get("max_rss_mb"),
        "threads": info.get("threads"),
        "hardware": "CPU Basic, 2 vCPU, 16 GB",
    }
    print(json.dumps(row, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
