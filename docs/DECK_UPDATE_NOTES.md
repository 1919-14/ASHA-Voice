# Deck update notes

The submitted deck (`docs/pitch deck/ASHA-Voice_TALQ_Pitch_Deck.pdf`) was exported
before the finale work. If it is re-exported, every claim below is already backed by
a generated number; do not add a claim that is not in this table.

| Claim to use | Number | Where it comes from |
|---|---|---|
| The gate cuts silent error against plain dictation | 12.0% vs 40.5% | `docs/EVAL_RESULTS.md`, System B "all" row |
| It costs a few questions, not many | 3.62 read-backs/visit, 0% over the cap | same table |
| Field accuracy after the read-backs | 59.5% → 85.0% | same table |
| Danger rules fire on confirmed values | 100.0% recall on 39 scripted cases | `docs/EVAL_RESULTS.md`, Round 1 targets |
| Residual risk is stated with an interval | 17.5% at 2.52 read-backs, 95% CI 15.7–19.2% | `docs/EVAL_RESULTS.md` risk-coverage block, `docs/figs/risk_coverage.svg` |
| Calibration is measured, not assumed | ECE 20.51% → 6.87% | `docs/EVAL_RESULTS.md` calibration block |
| Weak tracks are visible, not averaged away | ANC 14.4% silent error; HBNC 11.9%; GENERAL 9.2% | `docs/EVAL_RESULTS.md`, per-track table |
| Routing is measured on a fixed set | 60/60, 20 cases per track | `docs/EVAL_RESULTS.md`, router table |
| Names survive real speech (titles, kin, context) | 1675 of 1675 generated cases | `docs/NLP_RESULTS.md` |
| Spelling and script variation no longer defeats matching | 84.4% → 97.5% on 397 variants, 0/31 false matches | `docs/NLP_RESULTS.md` |
| The owner's real sentences work without a key | 11/11 fully correct | `docs/MESSY_TRANSCRIPTS.md` |
| A passing illness is asked about on the next visit | fever with no temperature -> fever follow-up on visit 2 | `backend/tests/test_open_issues.py`, `docs/CONTRACT.md` (OPEN-1) |
| A cure is one large tap, not a sentence | 56 px buttons, icon + word + colour, 10-second undo | `frontend/src/components/IssueChips.test.tsx`, D-039 |
| Whose next survey is due is visible, not remembered | 7/30/month/custom totals, overdue/today/soon/later deadlines from device records, one per name+village | `frontend/src/lib/tracker.test.ts`, `frontend/src/screens/Tracker.test.tsx`, D-040 |
| A paper-style summary is device-local and printable | pregnant/newborn tables, missing values as dashes, safe CSV with formula escaping, print CSS; **not** an official RCH/NHM register | `frontend/src/lib/anmSummary.test.ts`, `frontend/src/screens/Summary.tsx` |
| Workflow milestones are counted, not promised | ANC/institutional delivery/HBNC/immunisation from stored visits; no amount is shown while every `amount_inr` is null and `source` is empty | `frontend/src/lib/milestones.test.ts`, `backend/tests/test_incentives.py` |
| A failed extraction is not lost | exact raw note kept locally as **needs review** with retry/delete; no server call on that path | `frontend/src/lib/failedNotes.test.ts`, `frontend/src/components/FailedTray.test.tsx` |
| Offline fallback is limited and labelled | six digit-only measurements, all amber with `offline_lite`, read back; server result replaces it | `frontend/src/lib/offlineLite.test.ts`, `README.md` |

Say "simulated" wherever the evaluation is mentioned: recognition errors and worker
behaviour are generated, not observed. The honest framing is stronger than a claim the
project cannot support.
