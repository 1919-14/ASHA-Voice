# Deck update notes

The submitted deck (`docs/pitch deck/ASHA-Voice_TALQ_Pitch_Deck.pdf`) was exported
before the finale work. If it is re-exported, every claim below is already backed by
a generated number; do not add a claim that is not in this table.

| Claim to use | Number | Where it comes from |
|---|---|---|
| The gate cuts silent error against plain dictation | 11.8% vs 44.2% | `docs/EVAL_RESULTS.md`, System B "all" row |
| It costs a few questions, not many | 3.23 read-backs/visit, 0% over the cap | same table |
| Field accuracy after the read-backs | 55.8% → 84.7% | same table |
| Danger rules fire on confirmed values | 91.7% recall on 24 scripted cases | `docs/EVAL_RESULTS.md`, Round 1 targets |
| Residual risk is stated with an interval | 11.4% at 2.24 read-backs, 95% CI 9.2–13.5% | `docs/EVAL_RESULTS.md` risk-coverage block, `docs/figs/risk_coverage.svg` |
| Calibration is measured, not assumed | ECE 12.72% → 8.71% | `docs/EVAL_RESULTS.md` calibration block |
| Names survive real speech (titles, kin, context) | 1675 of 1675 generated cases | `docs/NLP_RESULTS.md` |
| Spelling and script variation no longer defeats matching | 84.4% → 97.5% on 397 variants, 0/31 false matches | `docs/NLP_RESULTS.md` |
| The owner's real sentences work without a key | 11/11 fully correct | `docs/MESSY_TRANSCRIPTS.md` |
| A passing illness is asked about on the next visit | fever with no temperature -> fever follow-up on visit 2 | `backend/tests/test_open_issues.py`, `docs/CONTRACT.md` (OPEN-1) |
| A cure is one large tap, not a sentence | 56 px buttons, icon + word + colour, 10-second undo | `frontend/src/components/IssueChips.test.tsx`, D-039 |
| Whose next survey is due is visible, not remembered | 7/30/month/custom totals, overdue/today/soon/later deadlines from device records, one per name+village | `frontend/src/lib/tracker.test.ts`, `frontend/src/screens/Tracker.test.tsx`, D-040 |

Say "simulated" wherever the evaluation is mentioned: recognition errors and worker
behaviour are generated, not observed. The honest framing is stronger than a claim the
project cannot support.
