"""POST /api/extract.

One request does everything the client needs for the review screen: normalise,
extract, score, plan the read-backs, evaluate danger rules.
"""

from __future__ import annotations

import math
import re
import time
from dataclasses import replace
from datetime import date
from typing import Any

from fastapi import APIRouter, Request

from app.api.danger import alert_out
from app.config import MAX_TRANSCRIPT_CHARS
from app.engine import audit, calibration, cascade, planner, reasons, trends
from app.engine import open_issues as open_issue_engine
from app.engine.confidence import ScoredField, green_threshold, score_candidate
from app.engine.config import AMBER_THRESHOLD, DEFAULT_ASR_CONFIDENCE, STATUS_GREEN
from app.engine.planner import READBACK_CAP, ReadbackItem, plan_readbacks
from app.engine.rules import evaluate_danger, is_plausible
from app.llm.limits import client_id, limits
from app.llm.merge import merge_candidates
from app.llm.runtime import get_llm
from app.nlp import field_specs, gliner, measurements
from app.nlp import router as track_router
from app.nlp.extractor import FieldCandidate, extract, negated_conditions
from app.nlp.ngram import rescore
from app.schemas import (
    ExtractRequest,
    ExtractResponse,
    FieldOut,
    KinReference,
    MetaOut,
    OpenIssue,
    ReadbackOut,
    Thresholds,
    TrendNoticeOut,
)

router = APIRouter(tags=["extract"])

def _sort_key(field: ScoredField, order: tuple[str, ...]) -> int:
    """Response order follows the active track's field list, not extraction order."""
    try:
        return order.index(field.name)
    except ValueError:
        return len(order)


def _replace_word(text: str, alias: str, canonical: str) -> str:
    """Whole-word, case-insensitive alias replacement on the raw transcript."""
    return re.sub(
        rf"(?<!\w){re.escape(alias)}(?!\w)", canonical, text, flags=re.IGNORECASE
    )


def _apply_hints(extraction: object, hints: object) -> object:
    """Add a strict candidate for a locally confirmed name or village.

    The rules always win: a hint only fills a field the rules did not find. That
    keeps a stale local alias from overwriting what the note plainly says.
    """
    from app.nlp.extractor import Extraction

    assert isinstance(extraction, Extraction)
    candidates = dict(extraction.candidates)
    text = extraction.normalized.text
    for field_name, values in (("name", hints.names), ("village", hints.villages)):
        if field_name in candidates:
            continue
        for value in values:
            if not value:
                continue
            if re.search(rf"(?<!\w){re.escape(str(value))}(?!\w)", text, re.IGNORECASE):
                candidates[field_name] = FieldCandidate(
                    name=field_name,
                    value=str(value),
                    span=(0, 0),
                    match_type="strict",
                    match_score=1.0,
                    notes=("lexicon_hint",),
                )
                break
    return replace(extraction, candidates=candidates)


def _same_value(left: object, right: object) -> bool:
    """Whether two canonical values for one slot mean the same thing."""
    if isinstance(left, list) and isinstance(right, list):
        return [str(item) for item in left] == [str(item) for item in right]
    if isinstance(left, dict) and isinstance(right, dict):
        return left == right
    return str(left).strip().lower() == str(right).strip().lower()


def _decided_by(notes: object) -> str:
    """Provenance from the candidate's own notes, which survive scoring."""
    if not isinstance(notes, list | tuple | set | frozenset):
        return "rules"
    values = {str(note) for note in notes}
    if "decided_by_llm" in values:
        return "llm"
    if "gliner_proposal" in values:
        return "gliner"
    return "rules"


def _arbitrate(
    candidates: dict[str, FieldCandidate],
    conflicts: dict[str, FieldCandidate],
    llm_values: dict[str, object],
    valid: object,
) -> dict[str, FieldCandidate]:
    """Accept the model's answer for a conflicted slot, with type/range only.

    The user's rule is that the model wins a genuine conflict and no further
    semantic rule check runs. A value outside the field's own range is not a
    semantic opinion, though: storing it would put an impossible reading in the
    record, so it is refused and the conflict stays visible.
    """
    decided = dict(candidates)
    for name, proposal in conflicts.items():
        if name not in llm_values:
            continue
        value = llm_values[name]
        check = valid(name, value) if callable(valid) else None
        if check is False:
            continue
        decided[name] = FieldCandidate(
            name=name,
            value=value,
            span=proposal.span,
            match_type="strict",
            match_score=1.0,
            notes=("decided_by_llm", "gliner_rules_conflict"),
        )
    return decided


def extract_response(
    request: ExtractRequest, http_request: Request | None = None
) -> ExtractResponse:
    """Extract and score one transcript.

    Kept separate from the route so the evaluation harness can call it directly;
    it has no request to pass and therefore no client address to limit.
    """
    today = request.today or date.today()
    started = time.perf_counter()
    # UTH: every real call this request makes, in the order it made them. Empty
    # unless the caller asked, so a normal response carries no debug payload.
    trace_steps: list[dict[str, Any]] = []

    def trace(stage: str, **fields: Any) -> None:
        if request.trace:
            trace_steps.append({"stage": stage, **fields})

    # NLP-2: when the recogniser offers alternatives, rank them with the domain
    # n-gram model and use the best one. Every alternative text is still kept for
    # the agreement signal, so one confident-but-wrong reading cannot win alone.
    texts = list(
        dict.fromkeys(
            [request.transcript, *(alternative.text for alternative in request.alternatives)]
        )
    )
    if len(texts) > 1:
        # Deduplication means the scores must be looked up by text, not by index.
        asr_by_text: dict[str, float] = {
            request.transcript: (
                request.asr_confidence
                if request.asr_confidence is not None and request.asr_confidence > 0
                else DEFAULT_ASR_CONFIDENCE
            )
        }
        for alternative in request.alternatives:
            asr_by_text[alternative.text] = max(
                asr_by_text.get(alternative.text, 0.0),
                alternative.confidence or 0.0,
            )
        ranked = rescore(
            texts,
            [asr_by_text[text] for text in texts],
            default_asr=DEFAULT_ASR_CONFIDENCE,
        )
        best_text = ranked[0].text if ranked else request.transcript
    else:
        best_text = request.transcript
    hints = request.lexicon_hints
    if hints is not None:
        # FED-1: aliases are applied before the rules see the text, so a spelling
        # this device already corrected resolves on the next visit.
        for alias, canonical in hints.aliases.items():
            if alias and canonical:
                best_text = _replace_word(best_text, alias, canonical)
    extraction = extract(best_text, today)
    if hints is not None:
        extraction = _apply_hints(extraction, hints)

    # GLNR: start the semantic proposal now and read it after scoring, so the HTTP
    # call overlaps the rules instead of being added to them.
    semantic = gliner.client()
    pending = gliner.submit(semantic, best_text) if semantic.enabled() else None

    # WF-A1: route before scoring, so a pregnancy note can never be scored on
    # baby weight (or the reverse). Prior track is used only for a plausible same
    # patient; an explicit request hint is always honoured.
    preliminary_values = {
        name: candidate.value for name, candidate in extraction.candidates.items()
    }
    prior_hint = None
    if (
        request.prior is not None
        and request.prior.active_track is not None
        and trends.same_patient(preliminary_values, request.prior.model_dump())
    ):
        prior_hint = request.prior.active_track
    decision = track_router.classify(
        extraction.normalized.text,
        candidates=extraction.candidates,
        hint=request.track or prior_hint,
    )
    allowed = track_router.allowed_fields(decision.track)
    candidates = {
        name: candidate
        for name, candidate in extraction.candidates.items()
        if name in allowed
    }
    track_order = track_router.field_order(decision.track)
    engine = "rules"
    llm_status = "disabled"
    tiers_used: list[str] = ["rules"]
    llm_called = False

    # Agreement is about the readings that lost; including the chosen text would
    # make every value agree with itself.
    alternatives = [text for text in texts if text != best_text]
    # Browsers report 0 when they have no confidence for an utterance, and a 0
    # would make every field look unsure. 0, NaN and negative all mean "missing",
    # so the documented default is used instead.
    asr = (
        request.asr_confidence
        if request.asr_confidence is not None
        and math.isfinite(request.asr_confidence)
        and request.asr_confidence > 0
        else DEFAULT_ASR_CONFIDENCE
    )

    def valid(field_name: str, value: object) -> bool:
        return is_plausible(field_name, value, today)

    def score_all(current: dict[str, object]) -> list[ScoredField]:
        rows = [
            score_candidate(
                candidate,
                asr_confidence=asr,
                alternatives=alternatives,
                noise_level=request.noise_level,
                today=today,
                is_valid=valid,
            )
            for candidate in current.values()
        ]
        rows.sort(key=lambda field: _sort_key(field, track_order))
        return rows

    scored = score_all(candidates)

    trace(
        "rules",
        summary=f"{len(candidates)} fields from the pattern tables",
        ms=round((time.perf_counter() - started) * 1000, 1),
        output={name: candidate.value for name, candidate in candidates.items()},
    )

    # GLNR: a proposal only fills a field the rules left empty, and never a field
    # the chosen track does not carry. A timeout, an open circuit or a dead Space
    # leaves the rules result exactly as it was.
    gliner_status = "disabled"
    conflicts: dict[str, FieldCandidate] = {}
    if pending is not None:
        proposal = gliner.resolve(pending, semantic.timeout + 1.0)
        gliner_status = proposal.status
        added = False
        if proposal.status == "ok":
            denied = negated_conditions(extraction.normalized.text)
            for field_name, proposal_candidate in proposal.candidates.items():
                if field_name not in allowed:
                    continue
                # The Space reads spans, not negation, so a denied condition must
                # not come back through a proposal.
                if field_name == "conditions" and denied:
                    proposal_candidate = replace(
                        proposal_candidate,
                        value=[
                            code
                            for code in proposal_candidate.value
                            if str(code) not in denied
                        ],
                    )
                    if not proposal_candidate.value:
                        continue
                current = candidates.get(field_name)
                if current is None:
                    candidates[field_name] = proposal_candidate
                    added = True
                elif not _same_value(current.value, proposal_candidate.value):
                    # A real disagreement on one slot, not a merge of whole texts.
                    conflicts[field_name] = proposal_candidate
        # A conflict is the tier contributing too: it is what sends the slot to
        # arbitration, so the response must not look like rules-only.
        if added or conflicts:
            if "gliner" not in tiers_used:
                tiers_used.append("gliner")
            if engine == "rules":
                engine = "rules+gliner"
        if added:
            scored = score_all(candidates)

        trace(
            "gliner",
            method="POST",
            url=proposal.url or f"{semantic.url}/extract",
            http_status=proposal.http_status,
            ms=proposal.ms,
            status=proposal.status,
            summary=(
                f"{len(proposal.candidates)} proposals · "
                f"{len(conflicts)} conflicts · added " + ("yes" if added else "nothing")
            ),
            request_body=proposal.request_body,
            output=proposal.entities,
        )

    # NLP-4: the tagger is a recovery tier, not a parallel extractor. It runs only
    # for a missing required field, and only when its span resolves to a lexicon
    # name. It cannot overwrite a name the rules already found.
    missing = cascade.unmet(scored)
    if missing and "name" in missing and "name" not in candidates:
        recovered = cascade.tagger_candidate(best_text)
        if recovered is not None:
            candidates = {**candidates, "name": recovered}
            tiers_used.append("tagger")
            scored = score_all(candidates)

    provider = get_llm()
    if provider is not None and (cascade.unmet(scored) or conflicts):
        # A failure here is never the request's failure: the lower tiers stand and
        # `meta.llm_status` says what happened.
        llm_called = True
        tiers_used.append("llm")
        peer = http_request.client.host if http_request and http_request.client else None
        forwarded = (
            http_request.headers.get("x-forwarded-for")
            if http_request is not None
            else None
        )
        blocked = limits.allow_llm(client_id(peer, forwarded))
        if blocked is not None:
            llm_status = blocked
        elif len(request.transcript) > MAX_TRANSCRIPT_CHARS:
            llm_status = "invalid_output"
        else:
            llm_started = time.perf_counter()
            try:
                outcome = provider.extract(
                    request.transcript, today=today, lang=request.lang
                )
            except Exception:  # noqa: BLE001 - optional feature, never fatal
                llm_status = "error"
            else:
                llm_status = outcome.status
                trace(
                    "llm",
                    method="POST",
                    url=getattr(provider, "base_url", "") or "third_party_chat_completions",
                    model=getattr(provider, "model", ""),
                    status=outcome.status,
                    ms=round((time.perf_counter() - llm_started) * 1000, 1),
                    summary=f"{len(outcome.values)} fields returned",
                    output=outcome.values,
                )
                if outcome.status == "ok":
                    candidates = merge_candidates(candidates, outcome.values)
                    # The model is another source, not an exemption from the track
                    # boundary: a fluent newline can otherwise reintroduce the
                    # mother's BP into a newborn visit after the rules were filtered.
                    candidates = {
                        name: candidate
                        for name, candidate in candidates.items()
                        if name in allowed
                    }
                    if conflicts:
                        candidates = _arbitrate(
                            candidates, conflicts, outcome.values, valid
                        )
                    engine = "rules+llm"
                    if "gliner" in tiers_used:
                        # Do not drop a tier that already contributed just
                        # because the model ran afterwards.
                        engine = "rules+gliner+llm"
                    scored = score_all(candidates)
    elif provider is not None:
        # Every required field is already green: the third party is not called.
        llm_status = "skipped"

    plan = list(plan_readbacks(scored))
    trace(
        "plan",
        summary=f"{len(plan)} read-back questions",
        output=[item.field for item in plan],
    )
    kin = extraction.kin_reference

    def has(field_name: str) -> bool:
        return any(field.name == field_name for field in scored)

    # A missing value is only asked when this patient is known to have the
    # condition it belongs to. Asking every patient for sugar or BP is unwanted
    # work: a person without diabetes does not need a sugar question.
    values = {name: candidate.value for name, candidate in candidates.items()}
    profile: set[str] = set()
    known_patient = False
    if request.prior is not None:
        prior_dump = request.prior.model_dump()
        if trends.same_patient(values, prior_dump):
            known_patient = True
            profile.update(request.prior.conditions)
            if request.prior.bp:
                profile.add("hypertension")
            if request.prior.blood_sugar is not None:
                profile.add("diabetes")
    # What the patient says now also counts, even on a first visit. A cure
    # removes the condition from the profile: a resolved illness is not asked
    # about again until the patient is affected by it once more.
    current_conditions = {str(code) for code in values.get("conditions") or []}
    resolved = set(extraction.resolved_conditions)
    profile -= resolved
    profile.update(current_conditions)

    # OPEN-1: episodic illnesses survive between visits. Prior state is only
    # used when the note is plausibly the same patient; otherwise it would ask
    # about a different person's fever.
    prior_issues = (
        request.prior.open_issues
        if request.prior is not None and known_patient
        else []
    )
    open_result = open_issue_engine.update(
        extraction.normalized.text,
        today,
        prior_issues,
        set(values),
    )

    asks: list[ReadbackItem] = []
    if decision.track in {"ANC", "GENERAL"} and not has("bp"):
        bp_code = "condition_bp_missing" if "hypertension" in profile else "bp_missing"
        # A known patient with no BP condition is not asked. A first visit, or a
        # different patient, still asks once, and the worker can skip it.
        if not (known_patient and "hypertension" not in profile):
            asks.append(
                ReadbackItem(
                    field="bp",
                    prompt_hinglish="BP kitna tha?",
                    prompt_en="What was the blood pressure?",
                    priority=1,
                    why_hinglish=reasons.REASONS[bp_code][0],
                    why_en=reasons.REASONS[bp_code][1],
                    skippable=True,
                )
            )

    if (
        decision.track == "GENERAL"
        and not has("blood_sugar")
        and "diabetes" in profile
    ):
        asks.append(
            ReadbackItem(
                field="blood_sugar",
                prompt_hinglish="Sugar kitna tha?",
                prompt_en="What was the blood sugar?",
                priority=1,
                why_hinglish=reasons.REASONS["condition_sugar_missing"][0],
                why_en=reasons.REASONS["condition_sugar_missing"][1],
                skippable=True,
            )
        )

    # A note that could be either track gets one disambiguating question, still
    # inside the four-question cap. It is not a clinical field and is never saved
    # as one; the UI resolves it before continuing.
    track_asks: list[ReadbackItem] = []
    if decision.reason == "track_ambiguous":
        track_asks.append(
            ReadbackItem(
                field="track",
                prompt_hinglish="Garbhvati hai ya bachcha?",
                prompt_en="Is this for a pregnant woman or a baby?",
                priority=1,
                why_hinglish="Track clear nahi hai, isliye pooch rahe hain.",
                why_en="The care track is unclear, so we are asking.",
            )
        )

    if not has("name"):
        if kin is not None:
            head = kin.get("head")
            relation = str(kin.get("relation") or "")
            reference = f"{head} ki {relation}" if head else relation
            asks.append(
                ReadbackItem(
                    field="name",
                    prompt_hinglish=f"Mareez ka naam kya hai? ({reference})",
                    prompt_en=(
                        f"What is the patient's name? (the {relation} of {head})"
                        if head
                        else f"What is the patient's name? (her {relation})"
                    ),
                    priority=1,
                    why_hinglish=reasons.REASONS["patient_name_missing_kin_reference"][0],
                    why_en=reasons.REASONS["patient_name_missing_kin_reference"][1],
                )
            )
        else:
            asks.append(
                ReadbackItem(
                    field="name",
                    prompt_hinglish="Mareez ka naam kya hai?",
                    prompt_en="What is the patient's name?",
                    priority=1,
                    why_hinglish=reasons.REASONS["patient_name_missing"][0],
                    why_en=reasons.REASONS["patient_name_missing"][1],
                )
            )

    # A recorded symptom can require a measurement. "Fever" without a
    # temperature is an incomplete fever record, so ask for it now. The field is
    # added by the normal read-back answer path and stored like any other.
    for required in measurements.required_for_symptoms(values.get("symptoms")):
        if has(required.name) or required.name not in allowed:
            continue
        asks.append(
            ReadbackItem(
                field=required.name,
                prompt_hinglish=required.missing_prompt("hinglish"),
                prompt_en=required.missing_prompt("en"),
                priority=1,
                why_hinglish=reasons.REASONS["measurement_missing"][0],
                why_en=reasons.REASONS["measurement_missing"][1],
            )
        )

    # OPEN-1: patient-specific follow-ups, oldest illness first. They sit above
    # the generic missing-field asks but below every red field: a value the
    # engine knows is impossible must be settled before a softer follow-up.
    open_asks: list[ReadbackItem] = []
    why_hinglish, why_en = reasons.why(("open_issue_followup",))
    for followup in open_result.followups:
        open_asks.append(
            ReadbackItem(
                field=followup.field,
                prompt_hinglish=followup.prompt_hinglish,
                prompt_en=followup.prompt_en,
                priority=1,
                why_hinglish=why_hinglish,
                why_en=why_en,
                skippable=True,
                reason="open_issue_followup",
            )
        )

    # Nothing extracted at all means the note was junk, not a visit with holes.
    # That case keeps the "nothing found" path instead of interrogating the worker.
    if scored:
        red_fields = {field.name for field in scored if field.status == "red"}
        red_plan = [item for item in plan if item.field in red_fields]
        other_plan = [item for item in plan if item.field not in red_fields]
        combined = [*red_plan, *track_asks, *open_asks, *asks, *other_plan]
        planned: list[ReadbackItem] = []
        seen_fields: set[str] = set()
        for item in combined:
            if item.field in seen_fields:
                continue
            seen_fields.add(item.field)
            planned.append(item)
            if len(planned) == READBACK_CAP:
                break
        plan = [
            replace(item, priority=index + 1) for index, item in enumerate(planned)
        ]
    elif track_asks:
        # No clinical field was found, but the note itself is genuinely ambiguous.
        # Ask the routing question instead of silently treating junk as GENERAL.
        plan = [replace(track_asks[0], priority=1)]

    # POL-4: occasionally read back a field the engine accepted. It is chosen only
    # when there is room inside the cap, so audits never push out a real question,
    # and the card is exactly the same as any other read-back.
    if len(plan) < READBACK_CAP and scored:
        planned = {item.field for item in plan}
        green_candidates = [
            field
            for field in scored
            if field.status == STATUS_GREEN and field.name not in planned
        ]
        seed = (
            request.audit_seed
            if request.audit_seed is not None
            else audit.stable_seed(extraction.normalized.text, today.isoformat())
        )
        chosen = audit.choose(green_candidates, seed)
        if chosen is not None:
            hinglish, english = reasons.why(("audit",))
            plan.append(
                ReadbackItem(
                    field=chosen.name,
                    prompt_hinglish=planner.prompt_hinglish(chosen),
                    prompt_en=planner.prompt_english(chosen),
                    priority=len(plan) + 1,
                    why_hinglish=hinglish,
                    why_en=english,
                    audit=True,
                )
            )

    # Cross-visit checks use the last saved visit only when it is plausibly the
    # same patient; they are notices next to the field, not danger alerts.
    trend_rows = (
        trends.notices(
            {name: candidate.value for name, candidate in candidates.items()},
            request.prior.model_dump(),
            today,
        )
        if request.prior is not None
        else []
    )
    trend_codes = {row.field: row.code for row in trend_rows}

    alerts = evaluate_danger(
        {name: candidate.value for name, candidate in candidates.items()},
        extraction.visit_kind,
        decision.track,
    )
    trace(
        "danger",
        summary=f"{len(alerts)} alerts in the {decision.track} track",
        output=[alert.rule_id for alert in alerts],
        ms=round((time.perf_counter() - started) * 1000, 1),
    )

    return ExtractResponse(
        normalized_transcript=extraction.normalized.text,
        fields=[
            FieldOut(
                name=field.name,
                value=field.value,
                display=field.display,
                confidence=field.confidence,
                status=field.status,
                reasons=list(field.reasons)
                + ([trend_codes[field.name]] if field.name in trend_codes else []),
                needs_readback=field.needs_readback,
                prob_correct=(
                    calibration.prob_correct(field.name, field.confidence)
                    if calibration.available()
                    else None
                ),
                label_en=(
                    measurements.label(field.name, "en")
                    or field_specs.label(field.name, "en")
                ),
                label_hinglish=(
                    measurements.label(field.name, "hinglish")
                    or field_specs.label(field.name, "hinglish")
                ),
                unit=measurements.unit(field.name),
                decided_by=_decided_by(
                    candidates[field.name].notes
                    if field.name in candidates
                    else ()
                ),
            )
            for field in scored
        ],
        readback_plan=[
            ReadbackOut(
                field=item.field,
                prompt_hinglish=item.prompt_hinglish,
                prompt_en=item.prompt_en,
                priority=item.priority,
                why_hinglish=item.why_hinglish,
                why_en=item.why_en,
                skippable=item.skippable,
                audit=item.audit,
                reason=item.reason,
            )
            for item in plan
        ],
        trend_notices=[
            TrendNoticeOut(
                field=row.field,
                reason_code=row.code,
                previous=row.previous,
                current=row.current,
                message_hinglish=row.message_hinglish,
                message_en=row.message_en,
            )
            for row in trend_rows
        ],
        danger_alerts=[alert_out(alert) for alert in alerts],
        meta=MetaOut(
            visit_kind=extraction.visit_kind,
            readback_cap=READBACK_CAP,
            thresholds=Thresholds(
                green=green_threshold("name", request.noise_level),
                amber=AMBER_THRESHOLD,
            ),
            engine=engine,
            llm_status=llm_status,
            track=decision.track,
            track_confidence=decision.confidence,
            track_reason=decision.reason,
            kin_reference=(
                KinReference(head=str(kin["head"]) if kin.get("head") else None,
                             relation=str(kin["relation"]))
                if kin is not None
                else None
            ),
            conditions_active=sorted(profile),
            conditions_resolved=sorted(resolved),
            open_issues=[
                OpenIssue(
                    code=issue.code,
                    opened_at=issue.opened_at,
                    last_asked_at=issue.last_asked_at,
                    missing_fields=list(issue.missing_fields),
                    status=issue.status,  # type: ignore[arg-type]
                )
                for issue in open_result.issues
            ],
            open_issues_resolved=list(open_result.resolved),
            tiers_used=tiers_used,
            llm_called=llm_called,
            gliner_status=gliner_status,
            gliner_conflicts=len(conflicts),
            trace=trace_steps,
        ),
    )


@router.post("/extract", response_model=ExtractResponse, response_model_exclude_none=True)
def post_extract(request: ExtractRequest, http_request: Request) -> ExtractResponse:
    """HTTP entry point: the client address is available for the AI rate limit."""
    return extract_response(request, http_request)
