# POST /api/danger — evaluate the rules on confirmed values

An extension beyond the supplied contract, which covers extraction and answers only.
`docs/CONTRACT.md` is untouched; this file documents the addition, like
`docs/RECORDS_API.md` does for records.

## Why it exists

`POST /api/extract` evaluates the danger rules on the values **as first heard**. The
worker can then correct a field. A blood pressure misheard as 115/70 and confirmed as
150/100 with a headache must raise `preg_high_bp_headache`; before this endpoint it did
not, and the visit saved silently next to a danger sign (issue #116).

The client calls this once, after verification and before saving, with the values it is
about to save.

## Request

```json
{
  "fields": {
    "bp": { "sys": 150, "dia": 100 },
    "symptoms": ["headache"],
    "pregnancy_months": 7
  },
  "visit_kind": "antenatal"
}
```

`fields` is the same per-field shape `/api/extract` returns in `fields[].value`. Unknown
field names are ignored rather than rejected, so a client can send everything it has.
`visit_kind` defaults to `general`, which matches only rules with no context.

## Response

```json
{
  "danger_alerts": [
    {
      "rule_id": "preg_high_bp_headache",
      "message_hinglish": "…",
      "message_en": "…",
      "matched_fields": ["bp", "symptoms"],
      "reviewed_by_clinician": false
    }
  ]
}
```

Empty `danger_alerts` means no rule matched. The shape is identical to the extraction
response's `danger_alerts`, so the client can replace one list with the other.

## Failure behaviour

This call is an addition, not a gate. If it fails — offline, server down — the client
keeps the alerts from extraction and continues. A network problem can therefore never
block saving a visit, and can never invent an alert that no rule produced.

## Tests

`backend/tests/test_danger.py`: a corrected pressure raises the rule; a corrected symptom
raises it; a correction that removes the danger clears it; context is respected; unknown
fields do not crash; alerts say they are unreviewed; the contract copy is byte-identical.
