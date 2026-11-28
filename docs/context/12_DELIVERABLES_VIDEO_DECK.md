# 12. Deliverables: demo video, deck, repo checklist

## 1. Demo video (YouTube, public or unlisted, 3 minutes maximum)
| Time | Show | Say |
|---|---|---|
| 0:00-0:20 | Title; one slide with the problem | Who the user is and the silent error problem in two sentences |
| 0:20-1:20 | Sample (a) spoken live on a phone: record card with colour badges | Fields extracted from Hinglish speech; only the BP is read back; she confirms by voice |
| 1:20-1:55 | Noisy toggle and a misheard number: app reads back, she corrects by voice | The gate catches an uncertain number instead of saving it silently |
| 1:55-2:20 | Danger prompt, offline save (airplane mode), then Sync now | Assists, does not diagnose; saving works offline |
| 2:20-2:45 | Metrics tab and `docs/EVAL_RESULTS.md` | Numbers computed from runs; assumptions stated (simulated ASR errors) |
| 2:45-3:00 | Terminal: `docker compose up --build`; close | One command, no keys |
Record on a real phone or laptop with Chrome. Do not show anything that was not actually run.

## 2. Pitch deck (PDF, text-based; write key points as text, not images)
1. **Problem and solution.** ASHA record burden and silent errors; confidence-gated read-back; what is built and demonstrated.
2. **Who it is for and how many.** Roughly a million ASHAs (Google India page); pregnant women and newborns benefit indirectly; ANMs and supervisors; start with ten ASHAs.
3. **What it depends on, and what if it gets costly or stops.** A table:
   | Dependency | Used for | If it gets costly or stops |
   |---|---|---|
   | Browser speech recognition (Chrome) | Speech in | Typed and sample input; optional server-side ASR profile (open-source, self-hosted) |
   | Browser speech synthesis voices | Read-back | Show the question large on screen; swap to open-source TTS |
   | Docker and open-source libraries (FastAPI, React, rapidfuzz) | Everything else | No paid services; self-hostable |
   | Wispr Flow | Build tool and evaluation baseline only | Not a runtime dependency |
   Also state honestly: offline = saving and sync queue; extraction runs on our backend.
4. **Launch plan.** First ten ASHAs through a local health centre or ANM contact; watch use, fix friction; then NGO and state health mission partnerships; supervised pilot with permissions; clinical rules reviewed by professionals before real use.
Use only facts that are true, and numbers from `docs/EVAL_RESULTS.md`.

## 3. Repo checklist
- Public; README accurate; LICENSE; no secrets in history; 300+ own lines.
- `docker compose up --build` works from a fresh clone; a second person verified it.
- Honest limitations section in the README.

## 4. Final submission checklist
- [ ] Repo public and verified by a second person
- [ ] Video uploaded (public or unlisted), 3 minutes or less, shows the product working
- [ ] Deck PDF text-extractable (`pdftotext` shows the four sections)
- [ ] Optional live link working (never blocks submission)
- [ ] Submission completed once, by the team lead account, before 30 Nov 11:59 pm (target: afternoon)
