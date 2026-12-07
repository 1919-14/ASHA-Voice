"""Episodic open illnesses that survive from one visit to the next.

A fever is not a chronic condition: it opens, is asked about on the next visit,
and is closed when the worker says it is over. This module owns that small state
machine, driven by `backend/app/data/open_issues.json`, so a new illness is a
JSON edit rather than a new branch.

Nothing here diagnoses. It recalls a problem the worker already reported and
asks the follow-up question she would otherwise have to remember.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.nlp import measurements

DATA = Path(__file__).resolve().parent.parent / "data" / "open_issues.json"

# A worker will not sit through an interrogation. Follow-ups are deliberately
# rarer than ordinary read-backs: at most two per visit, oldest first.
MAX_FOLLOWUPS = 2


@dataclass(frozen=True)
class IssueSpec:
    code: str
    label_en: str
    label_hinglish: str
    triggers: tuple[str, ...]
    fields: tuple[str, ...]
    followup_hinglish: str
    followup_en: str
    resolve: tuple[str, ...]


@dataclass(frozen=True)
class OpenIssueState:
    code: str
    opened_at: date
    last_asked_at: date | None
    missing_fields: tuple[str, ...]
    status: str = "open"


@dataclass(frozen=True)
class FollowUp:
    """One patient-specific question about a still-open illness."""

    code: str
    field: str
    prompt_hinglish: str
    prompt_en: str


@dataclass(frozen=True)
class UpdateResult:
    issues: tuple[OpenIssueState, ...]
    resolved: tuple[str, ...]
    followups: tuple[FollowUp, ...]


@lru_cache(maxsize=1)
def specs() -> dict[str, IssueSpec]:
    payload = json.loads(DATA.read_text(encoding="utf-8"))
    raw = payload.get("issues")
    if not isinstance(raw, dict):
        return {}
    result: dict[str, IssueSpec] = {}
    for code, entry in raw.items():
        if not isinstance(entry, dict):
            continue
        result[str(code)] = IssueSpec(
            code=str(code),
            label_en=str(entry.get("label_en", code)),
            label_hinglish=str(entry.get("label_hinglish", code)),
            triggers=tuple(str(value) for value in entry.get("triggers", [])),
            fields=tuple(str(value) for value in entry.get("fields", [])),
            followup_hinglish=str(entry.get("followup_hinglish", "")),
            followup_en=str(entry.get("followup_en", "")),
            resolve=tuple(str(value) for value in entry.get("resolve", [])),
        )
    return result


def label(code: str, lang: str) -> str:
    spec = specs().get(code)
    if spec is None:
        return code
    return spec.label_en if lang == "en" else spec.label_hinglish


def detect(text: str) -> dict[str, IssueSpec]:
    """Illnesses the note mentions, keyed by code."""
    found: dict[str, IssueSpec] = {}
    for code, spec in specs().items():
        if any(trigger and trigger in text for trigger in spec.triggers):
            found[code] = spec
    return found


def _resolved(spec: IssueSpec, text: str) -> bool:
    """True when a trigger and a cure phrase share one short clause.

    Keeping them in the same clause stops "kal bukhar tha. aaj sugar theek hai"
    from closing the fever by accident.
    """
    for trigger in spec.triggers:
        if not trigger:
            continue
        for phrase in spec.resolve:
            if not phrase:
                continue
            forward = re.search(
                re.escape(trigger) + r"[^.।]{0,40}?" + re.escape(phrase), text
            )
            backward = re.search(
                re.escape(phrase) + r"[^.।]{0,20}?" + re.escape(trigger), text
            )
            if forward is not None or backward is not None:
                return True
    return False


def _missing(spec: IssueSpec, present: set[str]) -> list[str]:
    return [field for field in spec.fields if field not in present]


def _prompt(spec: IssueSpec, field: str, lang: str) -> str:
    lead = spec.followup_en if lang == "en" else spec.followup_hinglish
    measured = measurements.get(field)
    missing = measured.missing_prompt(lang) if measured is not None else ""
    return f"{lead} {missing}".strip()


def update(
    text: str,
    today: date,
    prior: list[Any],
    present_fields: set[str],
) -> UpdateResult:
    """Open, refresh and resolve issues, then plan at most two follow-ups.

    `prior` is whatever the client sent as `prior.open_issues`; only fields are
    read from it, so a plain dict or the API model both work.
    """
    catalogue = specs()
    detected = detect(text)
    resolved_codes = {
        code for code, spec in detected.items() if _resolved(spec, text)
    }

    issues: dict[str, OpenIssueState] = {}
    for entry in prior:
        code = str(getattr(entry, "code", "") or "")
        spec = catalogue.get(code)
        if spec is None or code in resolved_codes:
            continue
        status = str(getattr(entry, "status", "open") or "open")
        if status == "resolved":
            continue
        opened = getattr(entry, "opened_at", None) or today
        if not isinstance(opened, date):
            opened = today
        issues[code] = OpenIssueState(
            code=code,
            opened_at=opened,
            last_asked_at=getattr(entry, "last_asked_at", None),
            missing_fields=tuple(_missing(spec, present_fields)),
            # A snooze lasts exactly one visit: it is honoured for the planning
            # below, then the issue is open again for the visit after.
            status="snoozed" if status == "snoozed" else "open",
        )

    for code, spec in detected.items():
        if code in resolved_codes:
            continue
        missing = tuple(_missing(spec, present_fields))
        if code in issues:
            old = issues[code]
            issues[code] = OpenIssueState(
                code=code,
                opened_at=old.opened_at,
                last_asked_at=today,
                missing_fields=missing,
                status=old.status,
            )
        else:
            issues[code] = OpenIssueState(
                code=code,
                opened_at=today,
                last_asked_at=None,
                missing_fields=missing,
            )

    ordered = tuple(sorted(issues.values(), key=lambda issue: (issue.opened_at, issue.code)))
    followups: list[FollowUp] = []
    for issue in ordered:
        if len(followups) >= MAX_FOLLOWUPS:
            break
        # Same-visit mentions are already covered by the ordinary missing-field
        # ask. A snoozed issue is deliberately skipped for one visit.
        if issue.opened_at >= today or issue.status != "open":
            continue
        spec = catalogue[issue.code]
        for field in issue.missing_fields:
            if len(followups) >= MAX_FOLLOWUPS:
                break
            followups.append(
                FollowUp(
                    code=issue.code,
                    field=field,
                    prompt_hinglish=_prompt(spec, field, "hinglish"),
                    prompt_en=_prompt(spec, field, "en"),
                )
            )

    # Snoozes are single-visit by construction: once planned, every issue is
    # returned as open for the next visit.
    reopened = tuple(
        OpenIssueState(
            code=issue.code,
            opened_at=issue.opened_at,
            last_asked_at=issue.last_asked_at,
            missing_fields=issue.missing_fields,
            status="open",
        )
        for issue in ordered
    )
    return UpdateResult(
        issues=reopened,
        resolved=tuple(sorted(resolved_codes)),
        followups=tuple(followups),
    )


def reset_cache() -> None:
    """Test hook for editing the JSON between cases."""
    specs.cache_clear()
