# Submission checklist

Deadline: **30 November 2026, 23:59 IST**. One submission, by the team lead account.
Target: submit in the afternoon, not at night.

| # | Item | State | Owner |
|---|---|---|---|
| 1 | Repo public, README accurate, no secrets in history | **Done** — clean-clone start passes; secret sweep clean | agent |
| 2 | `docker compose up --build` works from a fresh clone; a second person verified it | **Half** — verified by a fresh clone on this machine (P6); a second *person* still needs to run it | human |
| 3 | Video uploaded (public or unlisted), 3 minutes or less, product working | **Not started** — script in `docs/DEMO_SCRIPT.md` | human |
| 4 | Deck PDF, text-extractable, four sections present | **Not started** — content in `docs/DECK_OUTLINE.md` | human |
| 5 | Optional live link works (never blocks submission) | Not planned | — |
| 6 | Submission completed once, by the team lead | **Not started** | human |

## Before pressing submit

- [ ] `pdftotext deck.pdf -` shows the four sections (problem, users, dependencies,
      launch plan) as text.
- [ ] Video runtime, measured on the uploaded file, is 3:00 or less.
- [ ] Every number in the deck and video appears in `docs/EVAL_RESULTS.md` or was computed
      live in the app.
- [ ] No claim of per-word ASR confidence, no claim of fully offline extraction, no claim
      of clinical validation.
- [ ] Repo link opens in a private/incognito window (proves it is public).
- [ ] Submit once; save the confirmation screenshot.

## Known open items at submission time

- **#116** — danger rules are not re-evaluated after a correction; measured danger recall
  58.3% against a 90% target. Stated in the README, the deck appendix and the eval report.
- **Human tasks H-1..H-4** — real Chrome transcripts, Hindi lexicon review, clinician
  glance at the danger wording, a real microphone run. None is claimed as done.
