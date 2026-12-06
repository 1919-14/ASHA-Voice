"""POL-2: compare the threshold planner with the expected-harm planner.

    python -m eval.planner_compare

Both planners run on the same frozen test-split visits at every simulated noise
level, with the shipped cap of four. The metric is the harm-weighted expected
silent error from `eval.risk_coverage`: a wrong field that is not read back costs
its harm, and a read-back wrong field costs a tenth of it (a read-back is assumed
to fix 90% of mistakes). Lower is better; share of visits with no question is
reported too, because a planner that asks less for the same risk is the point.

The harm weights are clinician assumptions, and the corpus is simulated; the
table says so where it is written.
"""

from __future__ import annotations

import random

from app.api.extract import extract_response
from app.engine.confidence import ScoredField
from app.engine.planner import READBACK_CAP, harm_weight, plan_readbacks
from app.schemas import ExtractRequest
from eval.build_dataset import SEED, build, by_split
from eval.perturb import NOISE_LEVELS, perturb
from eval.risk_coverage import API_NOISE, MISSING, TODAY, _same


def collect(split: str = "test") -> list[list[tuple[ScoredField, bool]]]:
    """One visit's scored fields with whether each was wrong against truth."""
    examples = by_split(build(), split)
    visits: list[list[tuple[ScoredField, bool]]] = []
    for noise in NOISE_LEVELS:
        for index, example in enumerate(examples):
            perturbed = perturb(example, noise, random.Random(SEED + index))
            response = extract_response(
                ExtractRequest(
                    transcript=perturbed.text,
                    alternatives=list(perturbed.alternatives),
                    asr_confidence=perturbed.asr_confidence,
                    lang="hinglish",
                    noise_level=API_NOISE[noise],  # type: ignore[arg-type]
                    today=TODAY,
                )
            )
            visits.append(
                [
                    (
                        ScoredField(
                            name=field.name,
                            value=field.value,
                            display=field.display,
                            confidence=field.confidence,
                            status=field.status,
                        ),
                        not _same(field.value, example.truth.get(field.name, MISSING)),
                    )
                    for field in response.fields
                ]
            )
    return visits


def residual(visits: list[list[tuple[ScoredField, bool]]], mode: str) -> tuple[float, float]:
    """Harm-weighted silent error and mean read-backs for one planner."""
    total = 0.0
    wrong = 0.0
    asked = 0
    for visit in visits:
        plan = plan_readbacks([field for field, _wrong in visit], cap=READBACK_CAP, mode=mode)
        flagged = {item.field for item in plan}
        asked += len(flagged)
        for field, is_wrong in visit:
            weight = harm_weight(field.name)
            total += weight
            if is_wrong:
                wrong += weight * (0.1 if field.name in flagged else 1.0)
    return (wrong / total if total else 0.0), asked / len(visits)


def table(visits: list[list[tuple[ScoredField, bool]]]) -> str:
    threshold, threshold_reads = residual(visits, "threshold")
    harm, harm_reads = residual(visits, "expected_harm")
    winner = "expected_harm" if harm <= threshold else "threshold"
    return "\n".join(
        [
            "## Expected-harm planner (POL-2, test split)",
            "",
            f"{len(visits)} visits, cap {READBACK_CAP}, simulated corpus.",
            "",
            "| Planner | Harm-weighted silent error | Read-backs per visit |",
            "|---|---|---|",
            f"| Threshold | {threshold * 100:.2f}% | {threshold_reads:.2f} |",
            f"| Expected harm | {harm * 100:.2f}% | {harm_reads:.2f} |",
            "",
            f"Measured winner: **{winner}**. Expected harm becomes the default only "
            "if it is at least as good as the threshold planner on this split; "
            "`PLANNER=expected_harm` enables it for a trial. Harm weights are clinician "
            "assumptions, not measurements.",
            "",
        ]
    )


def main() -> None:
    text = table(collect("test"))
    print(text)

    from pathlib import Path

    target = Path(__file__).resolve().parents[2] / "docs" / "EVAL_RESULTS.md"
    if not target.exists():
        print("documentation file absent; the table above is the result")
        return
    body = target.read_text(encoding="utf-8")
    begin, end = "<!-- planner:begin -->", "<!-- planner:end -->"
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
