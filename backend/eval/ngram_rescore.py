"""NLP-2 evaluation: rules on the first alternative vs rescored vs oracle.

    python -m eval.ngram_rescore

All three rows use the same frozen test-split visits and the same simulated noise.
The corpus is generated, the alternatives are one-digit shifts, and the oracle is
the best field accuracy any alternative could give on that visit. This is a
simulated comparison, not a benchmark on human recordings.
"""

from __future__ import annotations

import random

from app.api.extract import extract_response
from app.schemas import ExtractRequest
from eval.build_dataset import SEED, build, by_split
from eval.perturb import NOISE_LEVELS, perturb
from eval.risk_coverage import API_NOISE, MISSING, TODAY, _same


def _correct(truth: dict, fields: list) -> int:
    hits = 0
    for field in fields:
        expected = truth.get(field.name, MISSING)
        hits += int(_same(field.value, expected))
    return hits


def _visit_accuracy(truth: dict, fields: list) -> float:
    if not truth:
        return 0.0
    return _correct(truth, fields) / len(truth)


def _extract(
    text: str,
    alternatives: list[dict] | None = None,
    *,
    asr: float = 0.8,
    noise: str = "low",
) -> list:
    response = extract_response(
        ExtractRequest(
            transcript=text,
            alternatives=alternatives or [],
            lang="hinglish",
            asr_confidence=asr,
            noise_level=API_NOISE[noise],  # type: ignore[arg-type]
            today=TODAY,
        )
    )
    return response.fields


def evaluate() -> dict[str, float]:
    examples = by_split(build(), "test")
    baseline = rescored = oracle = 0.0
    visits = 0
    for noise in NOISE_LEVELS:
        for index, example in enumerate(examples):
            perturbed = perturb(example, noise, random.Random(SEED + index))
            first = _extract(perturbed.text, asr=perturbed.asr_confidence, noise=noise)
            best = _extract(
                perturbed.text,
                list(perturbed.alternatives),
                asr=perturbed.asr_confidence,
                noise=noise,
            )
            oracle_best = max(
                _visit_accuracy(
                    example.truth,
                    _extract(
                        alternative["text"], asr=perturbed.asr_confidence, noise=noise
                    ),
                )
                for alternative in perturbed.alternatives
            )
            baseline += _visit_accuracy(example.truth, first)
            rescored += _visit_accuracy(example.truth, best)
            oracle += oracle_best
            visits += 1
    return {
        "visits": visits,
        "baseline": baseline / visits if visits else 0.0,
        "rescored": rescored / visits if visits else 0.0,
        "oracle": oracle / visits if visits else 0.0,
    }


def table(result: dict[str, float]) -> str:
    return "\n".join(
        [
            "## N-gram rescoring (NLP-2, simulated)",
            "",
            f"{int(result['visits'])} visit-noise cases on the frozen test split.",
            "The corpus is generated from the domain lists; alternatives are simulated.",
            "",
            "| Strategy | Field accuracy per visit |",
            "|---|---|",
            f"| Rules on first alternative | {result['baseline'] * 100:.1f}% |",
            f"| Rescored best alternative (shipped) | {result['rescored'] * 100:.1f}% |",
            f"| Oracle over alternatives (upper bound) | {result['oracle'] * 100:.1f}% |",
            "",
            "Rescoring combines ASR confidence, the smoothed trigram log-likelihood and "
            "a domain-plausibility term. The oracle is labelled simulated and is not "
            "achievable in production; no human recordings exist for this comparison.",
            "",
        ]
    )


def main() -> None:
    text = table(evaluate())
    print(text)
    from pathlib import Path

    target = Path(__file__).resolve().parents[2] / "docs" / "NLP_RESULTS.md"
    if not target.exists():
        print("NLP_RESULTS.md absent; the table above is the result")
        return
    body = target.read_text(encoding="utf-8")
    begin, end = "<!-- ngram:begin -->", "<!-- ngram:end -->"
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
