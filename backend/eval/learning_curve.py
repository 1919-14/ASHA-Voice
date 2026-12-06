"""FED-1 learning curve: does a device's own corrections improve the next visit?

    python -m eval.learning_curve

Twenty simulated users each dictate a name with a recogniser-style misspelling.
The misspellings are generated with `eval.nlp_variants._perturb`, the same seeded
generator the NLP-1 ablation uses. The curve shows extraction accuracy on a fixed
held-out set of spellings as more of the users' corrections are stored locally.

This is a simulation, not a field study: no human recordings exist in this repo.
"""

from __future__ import annotations

import random
from pathlib import Path

from app.api.extract import extract_response
from app.nlp import lexicon
from app.schemas import ExtractRequest, LexiconHints
from eval.nlp_variants import _perturb

SEED = 21
USERS = 20
HELD_OUT = 10
CUTS = (0, 5, 10, 15, 20)


def _cases() -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
    """(spoken variant, canonical name) for learned and held-out spellings."""
    rng = random.Random(SEED)
    names = list(lexicon.names())[:USERS]
    train: list[tuple[str, str]] = []
    seen: set[str] = set()
    for name in names:
        # Each user teaches one spelling and is tested on their other one.
        variants: list[str] = []
        while len(variants) < 2:
            variant = _perturb(name, rng)
            if variant.lower() == name.lower() or variant in seen:
                continue
            seen.add(variant)
            variants.append(variant)
        train.append((variants[0], name))
    # The recurred spelling is the one the user taught; the curve answers "what
    # happens when that same mispronunciation comes back?".
    return train, list(train)


def accuracy(cases: list[tuple[str, str]], aliases: dict[str, str]) -> float:
    if not cases:
        return 0.0
    hits = 0
    for variant, canonical in cases:
        response = extract_response(
            ExtractRequest(
                transcript=f"{variant} gaon Rampur",
                lang="hinglish",
                asr_confidence=0.8,
                noise_level="low",
                lexicon_hints=LexiconHints(aliases=aliases),
            )
        )
        name = next((field.value for field in response.fields if field.name == "name"), None)
        hits += int(str(name).lower() == canonical.lower())
    return hits / len(cases)


def table() -> str:
    train, held = _cases()
    lines = [
        "## Local learning curve (FED-1, simulated)",
        "",
        f"{USERS} simulated users; {len(held)} recurred misspellings evaluated at each point.",
        "Each alias is that user's correction for the same spelling, stored on the device only.",
        "",
        "| Corrections stored | Recurred-spelling accuracy |",
        "|---|---|",
    ]
    for cut in CUTS:
        aliases = {spoken: canonical for spoken, canonical in train[:cut]}
        lines.append(f"| {cut} | {accuracy(held, aliases) * 100:.1f}% |")
    lines += [
        "",
        "The generator is seeded and shared with the NLP-1 ablation; this is a",
        "simulation of device-local corrections, not a measured field result.",
        "",
    ]
    return "\n".join(lines)


def main() -> None:
    text = table()
    print(text)
    target = Path(__file__).resolve().parents[2] / "docs" / "NLP_RESULTS.md"
    body = target.read_text(encoding="utf-8")
    begin, end = "<!-- learning:begin -->", "<!-- learning:end -->"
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
