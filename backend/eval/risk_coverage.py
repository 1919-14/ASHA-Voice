"""Risk-coverage: what is still silently wrong as the read-back budget grows.

    python -m eval.risk_coverage

Per field on the frozen **test** split, at every simulated noise level, the
extractor gives a confidence and the field is scored against truth. A budget of
`k` read-backs per visit reads back the `k` fields a strategy picks:

    random              a baseline with no information
    lowest confidence   this product's ordering, without the cap
    the gate            the shipped rule: read back every non-green field, cap 4

Residual silent error counts a wrong field that was not read back as 1.0 and a
wrong field that was read back as 0.1, because a read-back is corrected with
probability 0.9 (`eval.report.SUPPLY_PROBABILITY`). Using the expectation keeps
the curve deterministic; the bootstrap interval covers visit sampling, not that
0.9.

The harm-weighted variant weights fields by what a silent mistake costs
(`HARM_WEIGHT`), which is why its curve drops faster than the unweighted one.

The 95% interval is a seeded, 1000-resample bootstrap over visits on the test
split, and the SVG is written without any plotting dependency.
"""

from __future__ import annotations

import random
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from app.api.extract import extract_response
from app.schemas import ExtractRequest
from eval.build_dataset import SEED, Example, build, by_split
from eval.perturb import NOISE_LEVELS, perturb
from eval.report import SUPPLY_PROBABILITY

TODAY = date(2026, 11, 29)
BUDGETS = tuple(range(0, 9))
RANDOM_DRAWS = 20
BOOTSTRAP_DRAWS = 1000
BOOTSTRAP_SEED = SEED + 100

# A wrong blood pressure matters more than a wrong village name.
HARM_WEIGHT = {
    "bp": 3.0,
    "danger_symptoms": 3.0,
    "symptoms": 2.0,
    "pregnancy_months": 2.0,
    "baby_age_days": 2.0,
    "weight_kg": 2.0,
}
DEFAULT_HARM = 1.0

API_NOISE = {"low": "low", "medium": "high", "high": "high"}


@dataclass(frozen=True)
class Field:
    """One extracted field, scored against truth."""

    name: str
    confidence: float
    wrong: bool
    flagged: bool

    @property
    def harm(self) -> float:
        return HARM_WEIGHT.get(self.name, DEFAULT_HARM)


MISSING = object()


def _same(left: object, right: object) -> bool:
    if left is MISSING or right is MISSING:
        return False
    if isinstance(right, dict) and isinstance(left, dict):
        return left == right
    if isinstance(right, list) and isinstance(left, list):
        return sorted(map(str, left)) == sorted(map(str, right))
    if isinstance(right, int | float) and isinstance(left, int | float):
        return float(left) == float(right)
    return str(left).strip().lower() == str(right).strip().lower()


def collect(split: str = "test") -> list[list[Field]]:
    """One list of scored fields per visit, in a fixed order so numbers repeat."""
    examples: list[Example] = by_split(build(), split)
    visits: list[list[Field]] = []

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
            flagged = {item.field for item in response.readback_plan}
            visits.append(
                [
                    Field(
                        name=item.name,
                        confidence=float(item.confidence),
                        wrong=not _same(
                            item.value, example.truth.get(item.name, MISSING)
                        ),
                        flagged=item.name in flagged,
                    )
                    for item in response.fields
                ]
            )
    return visits


def _residual(visits: list[list[Field]], chosen: list[set[int]]) -> float:
    """Expected silent error, over all fields, for the fields each visit read back."""
    total = 0.0
    wrong = 0.0
    for fields, read in zip(visits, chosen, strict=True):
        for index, field in enumerate(fields):
            total += 1.0
            if field.wrong:
                # A wrong field that is read back is still wrong 1 - 0.9 of the time.
                wrong += (1.0 - SUPPLY_PROBABILITY) if index in read else 1.0
    return wrong / total if total else 0.0


def _weighted_residual(visits: list[list[Field]], chosen: list[set[int]]) -> float:
    total = sum(field.harm for fields in visits for field in fields)
    wrong = 0.0
    for fields, read in zip(visits, chosen, strict=True):
        for index, field in enumerate(fields):
            if field.wrong:
                weight = field.harm
                wrong += weight * ((1.0 - SUPPLY_PROBABILITY) if index in read else 1.0)
    return wrong / total if total else 0.0


def _lowest_confidence(visits: list[list[Field]], budget: int) -> float:
    chosen = []
    for fields in visits:
        order = sorted(range(len(fields)), key=lambda index: fields[index].confidence)
        chosen.append(set(order[:budget]))
    return _residual(visits, chosen)


def _weighted_lowest_confidence(visits: list[list[Field]], budget: int) -> float:
    chosen = []
    for fields in visits:
        order = sorted(
            range(len(fields)),
            key=lambda index: fields[index].confidence / fields[index].harm,
        )
        chosen.append(set(order[:budget]))
    return _weighted_residual(visits, chosen)


def _random(visits: list[list[Field]], budget: int) -> float:
    """Average over fixed draws so the baseline does not move between runs."""
    rng = random.Random(BOOTSTRAP_SEED)
    scores = []
    for _ in range(RANDOM_DRAWS):
        chosen = []
        for fields in visits:
            order = list(range(len(fields)))
            rng.shuffle(order)
            chosen.append(set(order[:budget]))
        scores.append(_residual(visits, chosen))
    return sum(scores) / len(scores)


def _gate(visits: list[list[Field]]) -> tuple[float, float]:
    """The shipped policy: its residual error and its mean read-backs per visit."""
    chosen = [{index for index, field in enumerate(fields) if field.flagged} for fields in visits]
    readbacks = sum(len(items) for items in chosen) / len(visits)
    return _residual(visits, chosen), readbacks


def _gate_weighted(visits: list[list[Field]]) -> float:
    chosen = [{index for index, field in enumerate(fields) if field.flagged} for fields in visits]
    return _weighted_residual(visits, chosen)


def _percentile(values: list[float], fraction: float) -> float:
    ordered = sorted(values)
    position = fraction * (len(ordered) - 1)
    low = int(position)
    high = min(low + 1, len(ordered) - 1)
    weight = position - low
    return ordered[low] * (1 - weight) + ordered[high] * weight


def bootstrap(visits: list[list[Field]], budget: int = 4) -> tuple[float, float]:
    """95% interval for the gate's residual error, resampling visits."""
    rng = random.Random(BOOTSTRAP_SEED)
    estimates = []
    for _ in range(BOOTSTRAP_DRAWS):
        sample = [visits[rng.randrange(len(visits))] for _ in range(len(visits))]
        chosen = [
            {index for index, field in enumerate(fields) if field.flagged}
            for fields in sample
        ]
        estimates.append(_residual(sample, chosen))
    return _percentile(estimates, 0.025), _percentile(estimates, 0.975)


def table(visits: list[list[Field]]) -> str:
    gate_error, gate_readbacks = _gate(visits)
    gate_harm = _gate_weighted(visits)
    low, high = bootstrap(visits)

    lines = [
        "## Risk-coverage (test split)",
        "",
        f"{len(visits)} visits, {sum(len(fields) for fields in visits)} extracted fields.",
        "Residual silent error counts a wrong field that is not read back as 1.0 and a",
        "read-back wrong field as 0.1, so a read-back is assumed to fix 90% of mistakes.",
        "",
        "| Read-backs per visit | Random (baseline) | Lowest confidence | Harm-weighted |",
        "|---|---|---|---|",
    ]
    for budget in BUDGETS:
        lines.append(
            f"| {budget} | {_random(visits, budget) * 100:.1f}% "
            f"| {_lowest_confidence(visits, budget) * 100:.1f}% "
            f"| {_weighted_lowest_confidence(visits, budget) * 100:.1f}% |"
        )
    lines += [
        "",
        f"The shipped gate reads back **{gate_readbacks:.2f}** fields per visit and leaves",
        f"**{gate_error * 100:.1f}%** of fields silently wrong "
        f"(95% CI {low * 100:.1f}%–{high * 100:.1f}%), harm-weighted {gate_harm * 100:.1f}%.",
        "This is residual risk, not the same number as the gate table above: that",
        "table counts a read-back as a fix and reports exposure (`silent_error_rate`),",
        "while this counts what a read-back still misses one time in ten.",
        "Figure: `docs/figs/risk_coverage.svg` (written by this script).",
        "The interval is a seeded 1000-resample bootstrap over visits; the 0.9",
        "correction rate itself is an assumption, not something this interval covers.",
        "",
    ]
    return "\n".join(lines)


def _svg(visits: list[list[Field]], path: Path) -> None:
    width, height = 720, 420
    left, right, top, bottom = 70, 24, 30, 60
    plot_w, plot_h = width - left - right, height - top - bottom
    max_error = 0.35  # fixed so the vertical scale is honest and comparable

    def x(budget: int) -> float:
        return left + plot_w * budget / (len(BUDGETS) - 1)

    def y(value: float) -> float:
        return top + plot_h * (1 - min(value, max_error) / max_error)

    gate_error, gate_readbacks = _gate(visits)
    series = {
        "random": [_random(visits, budget) for budget in BUDGETS],
        "lowest confidence": [_lowest_confidence(visits, budget) for budget in BUDGETS],
        "harm-weighted": [_weighted_lowest_confidence(visits, budget) for budget in BUDGETS],
    }
    colours = {"random": "#94a3b8", "lowest confidence": "#1d4ed8", "harm-weighted": "#0f766e"}

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" font-family="system-ui, sans-serif">',
        f'<rect width="{width}" height="{height}" fill="#ffffff"/>',
        f'<text x="{left}" y="18" font-size="14" font-weight="600">'
        "Residual silent error against read-back budget</text>",
    ]

    for step in range(0, 8):
        value = step * 0.05
        parts.append(
            f'<line x1="{left}" y1="{y(value):.1f}" x2="{width - right}" '
            f'y2="{y(value):.1f}" stroke="#e2e8f0" stroke-width="1"/>'
        )
        parts.append(
            f'<text x="{left - 10}" y="{y(value) + 4:.1f}" font-size="11" '
            f'text-anchor="end" fill="#475569">{value * 100:.0f}%</text>'
        )

    parts.append(
        f'<line x1="{left}" y1="{top}" x2="{left}" y2="{top + plot_h}" '
        'stroke="#334155" stroke-width="1"/>'
    )
    parts.append(
        f'<line x1="{left}" y1="{top + plot_h}" x2="{left + plot_w}" '
        f'y2="{top + plot_h}" stroke="#334155" stroke-width="1"/>'
    )

    for budget in BUDGETS:
        parts.append(
            f'<text x="{x(budget):.1f}" y="{top + plot_h + 18}" font-size="11" '
            f'text-anchor="middle" fill="#475569">{budget}</text>'
        )
    parts.append(
        f'<text x="{left + plot_w / 2}" y="{height - 14}" font-size="12" '
        'text-anchor="middle" fill="#334155">read-backs per visit</text>'
    )

    for name, values in series.items():
        points = " ".join(
            f"{x(budget):.1f},{y(value):.1f}"
            for budget, value in zip(BUDGETS, values, strict=True)
        )
        parts.append(
            f'<polyline points="{points}" fill="none" stroke="{colours[name]}" stroke-width="2"/>'
        )

    gate_x, gate_y = x(round(gate_readbacks)), y(gate_error)
    parts.append(
        f'<circle cx="{gate_x:.1f}" cy="{gate_y:.1f}" r="5" fill="#b91c1c"/>'
    )
    parts.append(
        f'<text x="{gate_x + 10:.1f}" y="{gate_y - 8:.1f}" font-size="11" fill="#b91c1c">'
        f"shipped gate ({gate_readbacks:.2f} read-backs)</text>"
    )

    for index, name in enumerate(series):
        legend_y = top + 12 + index * 20
        parts.append(
            f'<line x1="{width - right - 180}" y1="{legend_y}" x2="{width - right - 160}" '
            f'y2="{legend_y}" stroke="{colours[name]}" stroke-width="3"/>'
        )
        parts.append(
            f'<text x="{width - right - 152}" y="{legend_y + 4}" font-size="11" '
            f'fill="#334155">{name}</text>'
        )

    parts.append("</svg>")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(parts) + "\n", encoding="utf-8", newline="\n")


def main() -> None:
    visits = collect("test")
    markdown = table(visits)
    print(markdown)

    root = Path(__file__).resolve().parents[2]
    docs = root / "docs"
    if docs.is_dir():
        _svg(visits, docs / "figs" / "risk_coverage.svg")
        target = docs / "EVAL_RESULTS.md"
        text = target.read_text(encoding="utf-8") if target.exists() else "# Evaluation\n"
        begin, end = "<!-- risk-coverage:begin -->", "<!-- risk-coverage:end -->"
        block = f"{begin}\n{markdown}{end}\n"
        if begin in text and end in text:
            head, rest = text.split(begin, 1)
            _old, tail = rest.split(end, 1)
            text = head + block + tail
        else:
            text = text.rstrip() + "\n\n" + block
        target.write_text(text, encoding="utf-8", newline="\n")
        print(f"written to {target} and docs/figs/risk_coverage.svg")
    else:
        print("not inside a checkout; the table above is the result")


if __name__ == "__main__":
    main()
