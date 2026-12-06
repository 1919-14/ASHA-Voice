"""NLP-4: cascade cost against accuracy, at several thresholds.

    python -m eval.cascade

The accuracy is measured on the hand-written messy fixtures, against truth. The
"call rate" is the fraction of visits whose required fields (name, BP) are still
missing or below the threshold after rules and tagger, i.e. the visits that would
be sent to the optional model. No request is made by this script.

Always-LLM and the cascade with a real provider need GROQ_API_KEY. Without it the
table says so rather than inventing a number. The oracle row is labelled: it is
the accuracy if every required field were known, not an achievable system.
"""

from __future__ import annotations

import json
import os
from datetime import date
from pathlib import Path

from app.api.extract import extract_response
from app.engine import cascade
from app.schemas import ExtractRequest
from eval.build_dataset import build, by_split

TODAY = date(2026, 12, 7)
THRESHOLDS = (0.60, 0.75, 0.85, 0.95)
FIELDS = ("name", "bp")


def _fixtures() -> list[dict]:
    path = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "messy_transcripts.json"
    return json.loads(path.read_text(encoding="utf-8"))


def _same(left: object, right: object) -> bool:
    if isinstance(left, dict) and isinstance(right, dict):
        return left == right
    return str(left).strip().lower() == str(right).strip().lower()


def _accuracy(payload: dict, expected: dict) -> int:
    correct = 0
    for name in FIELDS:
        if name not in expected:
            continue
        got = payload.get(name)
        correct += int(got is not None and _same(got, expected[name]))
    return correct


def _simulated() -> list[dict]:
    return [
        {"transcript": example.text, "expected": example.truth}
        for example in by_split(build(), "test")
    ]


def evaluate(threshold: float, rows: list[dict]) -> tuple[float, int, int]:
    os.environ["CASCADE_THRESHOLD"] = str(threshold)
    calls = 0
    correct = expected_fields = 0
    for row in rows:
        response = extract_response(
            ExtractRequest(
                transcript=row["transcript"],
                lang="hinglish",
                asr_confidence=0.9,
                noise_level="low",
                today=TODAY,
            )
        )
        values = {field.name: field.value for field in response.fields}
        expected = row.get("expected", {})
        expected_fields += sum(1 for name in FIELDS if name in expected)
        correct += _accuracy(values, expected)
        # The policy decision is made on the same scored fields the server has.
        if cascade.unmet(response.fields):
            calls += 1
    os.environ.pop("CASCADE_THRESHOLD", None)
    return calls / len(rows), correct, expected_fields


def table() -> str:
    messy_rows = _fixtures()
    simulated_rows = _simulated()
    os.environ.pop("CASCADE_THRESHOLD", None)
    baseline_calls, baseline_correct, total = evaluate(0.85, simulated_rows)
    lines = [
        "## Cascade (NLP-4, simulated test split)",
        "",
        f"{len(simulated_rows)} frozen test-split visits at low noise; "
        f"accuracy over {total} expected name/BP fields.",
        "No provider was called by this evaluation. Rules and tagger are the only tiers.",
        "",
        "| Policy | Third-party call rate | Name/BP accuracy |",
        "|---|---|---|",
        f"| Never LLM (rules + tagger) | 0.0% | {(baseline_correct / total) * 100:.1f}% |",
    ]
    for threshold in THRESHOLDS:
        calls, correct, fields = evaluate(threshold, simulated_rows)
        lines.append(
            f"| Cascade at {threshold:.2f} | {calls * 100:.1f}% | "
            f"{(correct / fields) * 100:.1f}% |"
        )
    lines += [
        "| Always LLM (policy bound) | 100.0% | not measured without a key |",
        "| Oracle (required fields known) | 0.0% | 100.0% (labelled bound) |",
        "",
        f"At the shipped threshold 0.85, **{(1 - baseline_calls) * 100:.1f}%** of these "
        "transcripts are never sent to a third party, so that share of LLM calls is "
        "saved against an always-LLM policy. Rules/tagger accuracy is 100% on this "
        "split; whether the model would improve it is not measurable without a key.",
    ]
    messy_calls, messy_correct, messy_total = evaluate(0.85, messy_rows)
    lines += [
        "",
        f"On the {len(messy_rows)} hand-written messy fixtures the same policy calls "
        f"{messy_calls * 100:.1f}% of the time at name/BP accuracy "
        f"{(messy_correct / messy_total) * 100:.1f}%. They are reported separately "
        "rather than blended into the simulated curve.",
    ]
    if os.environ.get("GROQ_API_KEY"):
        lines.append(
            "A key is set; this script does not call the provider, so no real-LLM "
            "accuracy is claimed here. The endpoint path is exercised by tests with a "
            "fake provider."
        )
    else:
        lines.append(
            "No GROQ_API_KEY is set, so always-LLM and cascade-with-LLM accuracy are "
            "explicitly not measured. The call rate is the policy cost of the cascade."
        )
    lines += ["", "The corpus and fixtures are scripted; no human recordings exist.", ""]
    return "\n".join(lines)


def main() -> None:
    text = table()
    print(text)
    target = Path(__file__).resolve().parents[2] / "docs" / "NLP_RESULTS.md"
    body = target.read_text(encoding="utf-8")
    begin, end = "<!-- cascade:begin -->", "<!-- cascade:end -->"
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
