"""FED-2: simulated federated analytics, with honest baselines.

    python -m eval.federated

Forty simulated devices each correct a handful of fields. Local counts are clipped
at 10, Laplacian noise is added on the device (seeded), and the server publishes a
key only when at least three devices report it. The table compares that against no
sharing at all (nothing can be published) and centralised collection of exact counts.

No secure aggregation is simulated or claimed. This is a simulation, not a field
measurement, and the endpoint accepts whatever counts it is sent.
"""

from __future__ import annotations

import random
import statistics
from pathlib import Path

DEVICES = 40
KEYS = 120
K = 3
CLIP = 10
EPSILONS = (1.0, 2.0, 5.0)
SEED = 7


def world() -> tuple[dict[str, int], list[dict[str, int]]]:
    """True per-device clipped counts and their central total."""
    rng = random.Random(SEED)
    keys = [f"field_{index:02d}" for index in range(KEYS)]
    devices: list[dict[str, int]] = []
    total: dict[str, int] = {}
    for _ in range(DEVICES):
        local = {
            key: min(CLIP, max(1, int(rng.expovariate(0.5)) + 1))
            for key in rng.sample(keys, k=6)
        }
        devices.append(local)
        for key, count in local.items():
            total[key] = total.get(key, 0) + count
    return total, devices


def laplace(rng: random.Random, scale: float) -> int:
    return round(rng.expovariate(1 / scale)) * (1 if rng.random() < 0.5 else -1)


def federated(devices: list[dict[str, int]], epsilon: float) -> dict[str, int]:
    """What the server can publish: sums of per-device noisy counts, k-gated."""
    rng = random.Random(SEED + int(epsilon * 10))
    reports: list[dict[str, int]] = []
    for local in devices:
        noisy = {key: max(0, count + laplace(rng, 1 / epsilon)) for key, count in local.items()}
        reports.append({key: count for key, count in noisy.items() if count > 0})

    devices_by_key: dict[str, int] = {}
    totals: dict[str, int] = {}
    for report in reports:
        for key, count in report.items():
            devices_by_key[key] = devices_by_key.get(key, 0) + 1
            totals[key] = totals.get(key, 0) + count
    return {key: total for key, total in totals.items() if devices_by_key[key] >= K}


def table() -> str:
    truth, devices = world()
    shared = {key for key, count in truth.items() if count > 0}
    lines = [
        "## Simulated federated analytics (FED-2)",
        "",
        f"{DEVICES} simulated devices, {KEYS} fields, clip {CLIP}, k={K}. "
        "Noise is Laplacian on the device; counts are summed by the server.",
        "",
        "| Setting | Published keys | Coverage | Median count error |",
        "|---|---|---|---|",
        "| No sharing | 0 | 0.0% | n/a |",
    ]
    for epsilon in EPSILONS:
        published = federated(devices, epsilon)
        coverage = len(set(published) & shared) / len(shared)
        errors = [
            abs(published[key] - truth[key]) / truth[key]
            for key in published
            if truth.get(key)
        ]
        median = statistics.median(errors) if errors else 0.0
        lines.append(
            f"| Federated, epsilon={epsilon:g} | {len(published)} | "
            f"{coverage * 100:.1f}% | {median * 100:.1f}% |"
        )
    lines += [
        f"| Centralised, exact | {len(truth)} | 100.0% | 0.0% |",
        "",
        "Coverage counts only true keys published; the noise can also invent a count",
        "for a key a device really reported, which the k gate does not evaluate for",
        "truth. That is why this is described as analytics, not learning, and why the",
        "UI default is off.",
        "",
        "Reproduce with `python -m eval.federated` (seeded).",
        "",
    ]
    return "\n".join(lines)


def main() -> None:
    text = table()
    print(text)
    target = Path(__file__).resolve().parents[2] / "docs" / "NLP_RESULTS.md"
    body = target.read_text(encoding="utf-8")
    begin, end = "<!-- federated:begin -->", "<!-- federated:end -->"
    block = f"{begin}\n{text}{end}\n"
    if begin in body and end in body:
        head, rest = body.split(begin, 1)
        _old, tail = rest.split(end, 1)
        body = head + block + tail
    else:
        body = body.rstrip() + "\n\n" + block
    target.write_text(body, encoding="utf-8", newline="\n")
    print(f"written to {target}")


if __name__ == "__main__":
    main()
