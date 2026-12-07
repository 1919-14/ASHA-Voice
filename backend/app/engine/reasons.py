"""Reason codes as one short sentence, in both interface languages.

A code is what the engine knows; a sentence is what the worker can act on. The
read-back plan carries both, and the client speaks the sentence only when the
worker asks why (PROD-1). Order in `PRIORITY` decides which code is shown when a
field has several: the one that is most actionable for the worker wins over the
one that is merely technical.
"""

from __future__ import annotations

from collections.abc import Iterable

REASONS: dict[str, tuple[str, str]] = {
    "llm_rules_disagree": (
        "Rules aur model alag alag keh rahe hain, isliye confirm karna hai.",
        "The rules and the model disagree, so this needs confirming.",
    ),
    "patient_name_missing_kin_reference": (
        "Naam nahi mila, sirf rishtedar ka reference mila.",
        "No name was heard, only a relative was mentioned.",
    ),
    "invalid_value": (
        "Yeh value is field ke liye sahi nahi lagti.",
        "This value does not look valid for this field.",
    ),
    "low_asr_confidence": (
        "Awaaz saaf nahi aayi.",
        "The audio was not clear.",
    ),
    "alternatives_disagree": (
        "Do transcription alag alag hain.",
        "The two transcriptions differ.",
    ),
    "single_asr_alternative": (
        "Sirf ek transcription mila, cross-check nahi hua.",
        "Only one transcription was available, so it could not be cross-checked.",
    ),
    "loose_match": (
        "Yeh naam/gaon milta julta hai, pakka nahi.",
        "This name or village is a close match, not an exact one.",
    ),
    "fuzzy_match": (
        "Spelling milti julti hai, isliye pooch rahe hain.",
        "The spelling is close but not exact, so it is being checked.",
    ),
    "numeral_penalty": (
        "Ginti wali value hai, isliye dobara pooch rahe hain.",
        "This is a number, so it is being checked again.",
    ),
    "noise_high_threshold": (
        "Shor zyada tha, isliye zyada cheezein pooch rahe hain.",
        "The surroundings were noisy, so more fields are being confirmed.",
    ),
    "llm_only": (
        "Yeh sirf model se mila, rules se nahi.",
        "Only the model produced this, not the rules.",
    ),
    "llm_preferred_over_loose_rule": (
        "Model ka match rules se behtar tha.",
        "The model's match was better than the rules' loose one.",
    ),
    "llm_rules_agree": (
        "Rules aur model dono ek hi kehte hain.",
        "The rules and the model agree.",
    ),
    "baby_context_months": (
        "Mahine se din banaye gaye.",
        "The age was converted from months to days.",
    ),
    "baby_context_years": (
        "Saal se din banaye gaye.",
        "The age was converted from years to days.",
    ),
    "lexicon_hint": (
        "Yeh naam ya gaon is device par pehle confirm kiya gaya tha.",
        "This name or village was confirmed on this device before.",
    ),
    "tagger_fallback": (
        "Rules ko naam nahi mila, tagger ne lexicon se naam nikala.",
        "The rules missed the name; the tagger recovered it from the lexicon.",
    ),
    "audit": (
        "Yeh field engine ne accept kar liya tha; random check ke liye pooch rahe hain.",
        "The engine accepted this field; it is a random audit question.",
    ),
    "measurement_missing": (
        "Lakshan bola gaya, lekin uski value nahi mili, isliye pooch rahe hain.",
        "The symptom was mentioned but its measurement was missing, so it is being asked.",
    ),
    "open_issue_followup": (
        "Pichhli visit ki bimari abhi khatam nahi hui, isliye uska follow-up pooch rahe hain.",
        "This illness was still open at the last visit, so its follow-up is being asked.",
    ),
    "condition_bp_missing": (
        "Is mareez ko BP ki bimari hai, isliye aaj ka BP pooch rahe hain.",
        "This patient has a blood-pressure condition, so today's BP is being asked.",
    ),
    "condition_sugar_missing": (
        "Is mareez ko sugar ki bimari hai, isliye aaj ka sugar pooch rahe hain.",
        "This patient has diabetes, so today's blood sugar is being asked.",
    ),
    "bp_missing": (
        "Note me BP nahi mila.",
        "No blood pressure was found in the note.",
    ),
    "patient_name_missing": (
        "Note me mareez ka naam nahi mila.",
        "No patient name was found in the note.",
    ),
    "trend_bp_change": (
        "Pichhli visit se BP bahut badla hai.",
        "The blood pressure changed a lot since the last visit.",
    ),
    "trend_pregnancy_decrease": (
        "Pregnancy ke mahine pichhli visit se kam hain.",
        "The pregnancy months are lower than at the last visit.",
    ),
    "trend_baby_age": (
        "Bachche ki umar pichhli visit ki tareekh se nahi milti.",
        "The baby's age does not match the previous visit date.",
    ),
}

# Most actionable first. Technical codes (agreement, penalties) come after the
# ones that explain what the worker herself can check.
PRIORITY: tuple[str, ...] = (
    "llm_rules_disagree",
    "patient_name_missing_kin_reference",
    "invalid_value",
    "low_asr_confidence",
    "alternatives_disagree",
    "lexicon_hint",
    "tagger_fallback",
    "audit",
    "single_asr_alternative",
    "loose_match",
    "fuzzy_match",
    "numeral_penalty",
    "noise_high_threshold",
    "trend_bp_change",
    "trend_pregnancy_decrease",
    "trend_baby_age",
    "measurement_missing",
    "open_issue_followup",
    "condition_bp_missing",
    "condition_sugar_missing",
    "bp_missing",
    "patient_name_missing",
    "llm_only",
    "llm_preferred_over_loose_rule",
    "llm_rules_agree",
    "baby_context_months",
    "baby_context_years",
)

# Used when a field has no code at all: it is still asked, so it still needs an
# explanation the worker can understand.
FALLBACK = (
    "Yeh value pakki nahi hai, isliye confirm kar rahe hain.",
    "This value is not certain, so it is being confirmed.",
)


def pick(codes: Iterable[str]) -> str:
    """The most actionable code present, or "" when there is none."""
    present = set(codes)
    for code in PRIORITY:
        if code in present:
            return code
    return ""


def why(codes: Iterable[str]) -> tuple[str, str]:
    """One Hinglish and one English sentence for a field's reason codes."""
    code = pick(codes)
    if not code:
        return FALLBACK
    return REASONS[code]
