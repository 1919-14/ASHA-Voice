# 16. Review protocol and audit prompt

## 1. What to send for an external direction check
The public repo link (or a zip), the output of `docker compose up --build` and `scripts/clean_start_test.sh`, test outputs, `docs/EVAL_RESULTS.md`, the latest `docs/PHASE_n_REPORT.md`, `docs/DECISIONS.md`, `docs/QUESTIONS.md`, and a short screen recording of the sample flow.

## 2. What reviewers will check
- Does it start from a clean clone with one command and no keys?
- Is the tiny core real: extraction, badges, read-back of only uncertain fields, voice correction, danger prompt?
- Do numbers in docs and deck come from code, with assumptions stated?
- Is the offline claim limited to saving and the sync queue?
- Is Wispr Flow described honestly (build tool and baseline, not runtime)?

## 3. Red flags (we are going the wrong way if...)
- The main screen needs a key or an internet model.
- Extraction depends on a hosted LLM instead of the rule engine.
- Every field is read back, or none is (the gate is the product).
- Metrics are hand-typed or unseeded.
- Features beyond the tiny core appear before the core is solid.
- Docs claim per-word confidence, full offline extraction, or field results we do not have.

## 4. Audit prompt (run in a fresh agent session after every phase)
```
You are a strict reviewer. Do not write new features. Read the repo, docs/CONTRACT.md and docs/context/03_TARGET_FINAL_STATE.md.
Report: (1) which acceptance checks of phase N you could verify by running commands, with the real output;
(2) any hard rule from docs/context/00_MASTER_PROMPT.md section 3 that is broken;
(3) any claim in README or docs that the code does not support;
(4) any place where the API differs from docs/CONTRACT.md;
(5) a prioritised list of bugs and risks.
Never say something passes unless you ran it. End with a verdict: READY, READY WITH FIXES, or NOT READY, and the top 3 fixes.
```
