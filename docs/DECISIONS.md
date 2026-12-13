# Decisions

Every non-trivial engineering decision, in the format from
[`context/13_AUTONOMY_AND_DECISIONS.md`](context/13_AUTONOMY_AND_DECISIONS.md).
Decisions D-001 to D-007 come from the specification; D-008 onward were taken
during the build.

---

## D-001: Core logic lives in the Python backend, not the browser
- **Date/phase:** P0
- **Context:** Extraction, confidence, rules and planning could run in the browser or on the server.
- **Options considered:** (a) all in the browser, fully offline; (b) server-side rule engine behind a thin client.
- **Decision:** (b).
- **Why:** testable with pytest, evaluable with a seeded dataset, deterministic, and it reaches the 300-line bar with code that does real work.
- **Consequences:** extraction needs the api container. **Offline means saving and the sync queue**, not offline extraction. The README, the demo script and the deck must say this in those words.

## D-002: Rule-based extraction, no LLM on the default path
- **Date/phase:** P0
- **Decision:** JSON lexicons plus deterministic rules. No hosted model, no key, no download.
- **Why:** the app must start with zero configuration; results must be reproducible and fast.
- **Consequences:** coverage is bounded by the lexicons, so normaliser breadth is where effort goes.

## D-003: Browser speech recognition and synthesis
- **Date/phase:** P0
- **Decision:** Web Speech API for both directions, with typed input, sample chips and the keypad as fallbacks.
- **Why:** no key, no setup, no model download.
- **Consequences:** Chrome is the recommended browser and voices vary by machine. Never claim per-word ASR confidence: the API does not expose it.

## D-004: SQLite in a Docker named volume
- **Date/phase:** P0
- **Decision:** `sqlite3` from the standard library, file at `/data/asha.db`, volume `asha_data`.
- **Why:** zero setup, survives `docker compose down`, no service to run.
- **Consequences:** single-writer; acceptable for a demo and for one ASHA's phone-sized workload.

## D-005: Schema-driven fields and rules
- **Date/phase:** P0
- **Decision:** ranges, lexicons and danger rules live in JSON under `backend/app/rules/` and `backend/app/data/`.
- **Why:** the engine can be adapted without touching code, and the rules stay reviewable by a non-programmer.
- **Consequences:** no generic "framework" is built around this; a thin loader and a validated shape only.

## D-006: Read-back cap of four per visit
- **Date/phase:** P0
- **Decision:** at most four read-backs, ordered by risk then lowest confidence.
- **Why:** keeps the loop short enough that a worker actually finishes it.
- **Consequences:** the cap is product behaviour, not a tuning knob. Changing it needs a question, not a commit.

## D-007: Danger rules are data, flagged unreviewed
- **Date/phase:** P0
- **Decision:** every alert carries `reviewed_by_clinician: false` and wording that says "consider referral as per protocol".
- **Why:** clinical safety. The app assists and never diagnoses.
- **Consequences:** the UI and the docs must never present these rules as validated guidance.

---

## D-008: Reuse the existing GitHub repository `1919-14/ASHA-Voice`
- **Date/phase:** P0 bootstrap
- **Context:** The workflow names the repo `asha-voice`; `origin` was already `https://github.com/1919-14/ASHA-Voice.git`, public and empty.
- **Options considered:** (a) create a second repo named `asha-voice`; (b) use the existing one.
- **Decision:** (b).
- **Why:** GitHub repository names are case-insensitive, so `ASHA-Voice` and `asha-voice` are the same name. Creating a second repo would split the history and confuse the submission link.
- **Consequences:** the canonical URL keeps its capitalisation. Documentation refers to the repo generically.

## D-009: A project-local Python virtual environment
- **Date/phase:** P0
- **Context:** Local test runs need FastAPI, pytest and ruff.
- **Decision:** create `.venv/` at the repository root and run everything through it; never install packages globally.
- **Why:** keeps the machine's Python untouched and makes local runs reproducible. CI and the Docker images install their own copies from `requirements.txt`.
- **Consequences:** `.venv/` is gitignored; commands in docs use `.venv/Scripts/python.exe` on Windows and `.venv/bin/python` elsewhere.

## D-010: Merged branches are kept, not deleted
- **Date/phase:** P0
- **Context:** The workflow suggested `gh pr merge --squash --delete-branch`.
- **Decision:** squash-merge but keep the branch.
- **Why:** team preference: the branch is the readable record of what a task actually changed, and it allows resuming an issue without reconstructing it.
- **Consequences:** remote branch count grows. `main` stays the single source of truth.

## D-011: Force LF for scripts and container files
- **Date/phase:** P0
- **Context:** Development happens on Windows, where Git converts to CRLF by default. CRLF in a `#!/usr/bin/env bash` script produces `bad interpreter` inside a Linux container, and CRLF in a Dockerfile breaks directives.
- **Decision:** `.gitattributes` with `* text=auto eol=lf` plus explicit rules for `*.sh`, `Dockerfile` and `*.Dockerfile`.
- **Why:** the same commit must behave identically on Windows and Linux; CI runs on Linux.
- **Consequences:** verified by `git check-attr` (`eol: lf` for `scripts/*.sh` and both Dockerfiles) and by staging a deliberately CRLF file and confirming the index blob contains no `\r`.

## D-012: `pytest` and `httpx` live in `requirements.txt`
- **Date/phase:** P0
- **Context:** CI installs `requirements.txt` plus `ruff`, then runs `pytest`.
- **Options considered:** (a) a separate `requirements-dev.txt` and a CI change; (b) one pinned file.
- **Decision:** (b).
- **Why:** a second file plus a CI edit is more moving parts than the benefit justifies, and CI edits need their own issue.
- **Consequences:** the runtime image carries test dependencies. Revisited only if image size becomes a problem.

## D-013: Import font subsets, not whole families
- **Date/phase:** P0
- **Context:** `@fontsource/inter/400.css` pulls Cyrillic, Greek and Vietnamese subsets too.
- **Decision:** import `latin-*.css` and `devanagari-*.css` only.
- **Why:** this app can only render Latin and Devanagari. Whole-family imports produced 30 `woff2` files; subsets produce 6, and the built CSS drops from 15.53 kB to 6.16 kB.
- **Consequences:** adding another script later means adding its subset import explicitly.

## D-014: The clean-start script validates from inside the containers
- **Date/phase:** P0
- **Context:** The reference script piped JSON through host `python3 -m json.tool` and required host `curl`. This machine has no `python3`, and a judge's machine may have neither.
- **Decision:** parse JSON with `python` inside the api container over stdin; use host `curl` if present, else `wget` inside the web container.
- **Why:** the acceptance test should depend on Docker only, which is the one thing the hackathon requires anyway.
- **Consequences:** the JSON assertion still exercises the real response body, and nginx is exercised on both paths.

## D-015: Bundle 2-4 tightly related tasks per pull request
- **Date/phase:** P0
- **Context:** Time-box: P0 to P3 today, P4 to P6 tomorrow.
- **Decision:** one issue still gets one branch and one PR, but a PR may close two to four issues from the same phase when they are tightly related (for example compose plus its clean-start script).
- **Why:** halves the CI round trips without weakening review, as long as the diff stays in the same phase and is not a risky subsystem.
- **Consequences:** never bundled across phases, and never for the confidence engine, the dialogue state machine or storage, where a mistake is expensive to find.

## D-017: The numeral penalty applies only to risk-bearing numbers
- **Date/phase:** P2
- **Context:** `07_ENGINE_SPEC.md` applies `numeral_penalty` to any numeric field. With the default signals the base score is 0.93, so the penalty gives 0.837, which is amber. Sample (a) contains two numerics, `pregnancy_months` and `bp`, so the literal reading makes both amber and reads back both fields. That contradicts the Round 1 acceptance test that only the blood pressure is read back for that utterance. Full analysis in `docs/QUESTIONS.md` Q-001.
- **Options considered:** (a) penalise every numeric, accepting two read-backs for sample (a); (b) penalise only `bp`, `weight_kg`, `baby_age_days`, `next_visit`; (c) raise the amber band so 0.837 counts as green.
- **Decision:** (b).
- **Why:** the risk is not spread evenly across numbers. A wrong blood pressure, weight, baby age or date changes what happens to the patient; a wrong "seven months" is visible on the record card and is corrected in passing. Option (c) was rejected because it would also make a genuinely doubtful blood pressure green, which is precisely the silent error this product exists to prevent.
- **Consequences:** sample (a) reads back exactly one field, and the Round 1 claim stays true. The rule lives in `engine/config.py` as `RISK_BEARING_NUMERALS`, with a test pinning it. **This changes a product claim, so it needs team sign-off**; it is recorded as an assumption in Q-001, not as a settled fact.

## D-032: A pause never submits the visit
- **Date/phase:** P7, after the owner was cut off when pausing to think.
- **Context:** Chrome finalises a phrase and ends the recognition session at a pause; the app submitted that first phrase, so an ASHA worker speaking without a script lost the rest of the note.
- **Decision:** visit capture runs with `keepListening`: each final phrase is appended, the session restarts after a pause, and only **Ho gaya / Done** moves the visit to extraction. The screen shows every phrase heard and says a pause is allowed. Ten seconds are allowed before the first word; a microphone or network failure after some phrases keeps them rather than discarding the note.
- **Why:** the worker, not the browser's silence detector, knows when the visit note is complete.
- **Consequences:** the microphone indicator stays on until Done or Rukein; answer-by-voice stays single-shot, so a failed answer still cannot move the visit.
- **Verified:** hook test simulates a final phrase plus session end and asserts the microphone reopens without a result submit; `browser_check.mjs listening` asserts the Done button and the pause hint on screen.

## D-031: A Help tab teaches the loop in place
- **Date/phase:** P7, after the owner asked for a how-to page.
- **Context:** a README does not travel with a phone demo, and first-time users on the live Space asked which button to press.
- **Decision:** a fourth tab renders five steps, each a real screenshot with numbered markers drawn over the control and matching numbered points, in the chosen language (`frontend/src/help.ts`, `frontend/src/screens/Help.tsx`). Screenshots live in `frontend/public/help/`.
- **Why:** the marker and the point share a number, so no manual and no new dependency; percentage coordinates keep markers on target at any width.
- **Consequences:** ~380 KB of images in the build; the page is a static view, so it never touches the visit state.

## D-030: The app shell is never cached, and old records get a summary
- **Date/phase:** P7, from the owner testing the live Space.
- **Context:** a browser that had the Space open kept an old `index.html` (FastAPI sent no cache header, unlike nginx in compose), so a deploy was invisible: old UI, old records screen, old answer-by-voice bug. Records saved before summaries existed showed a card with no summary line.
- **Decision:** serve `index.html` and the SPA fallback with `Cache-Control: no-cache, must-revalidate`; hashed assets stay cacheable. On `GET /api/records`, fill an empty summary with the deterministic local template from the stored fields.
- **Why:** the shell is the only file that maps a deploy to new asset hashes; and an empty summary line looks like the feature is missing.
- **Consequences:** a reload after deploy picks up the new build everywhere; old records read as "Sunita — antenatal visit... BP 150/100." without being rewritten.

## D-029: A failed answer-by-voice never moves the visit
- **Date/phase:** P7, from the owner's live test.
- **Context:** on the read-back screen, tapping "Bolkar batao" and saying nothing made the microphone's `no-speech` failure flow through the visit reducer: the first failure showed the error screen, the second dropped to idle, and the draft looked lost.
- **Decision:** the answer capture reports its failure beside the question (`voiceError`), never as `SPEECH_FAILED`; and the reducer ignores `SPEECH_FAILED` outside `idle`, `listening` and `error`, so a late microphone event cannot reset a visit in progress.
- **Why:** losing a record because the worker paused is the worst failure this product can have; silence must be a retry, not a reset.
- **Consequences:** the Verify screen stays put with the same values and says "Awaaz nahi aayi. Phir se bolein, ya keypad se likhein." The next tap clears the note. `scripts/browser_check.mjs voice` reproduces the case with a fake microphone and asserts the screen and question survive.

## D-028: The default model is `openai/gpt-oss-120b`
- **Date/phase:** P7, found on the live Space.
- **Context:** Groq shut down `llama-3.3-70b-versatile` for free and developer tiers on 2026-08-16; a key made after that date got HTTP 400 and the API reported only `error`, then `model_unavailable` once the status was named.
- **Decision:** default to Groq's recommended replacement `openai/gpt-oss-120b`, keep `GROQ_LLM_MODEL` as the override, and raise the completion budget to 800 tokens for the reasoning model.
- **Why:** a retired default made the optional feature fail silently for every operator, which looks identical to a broken key.
- **Consequences:** `/api/capabilities` reports the model in use; `llm_status` distinguishes `auth_failed`, `model_unavailable`, `upstream_error` and `rate_limited`, so the next change of model is one variable, not a debugging session.

## D-027: A name before the village, and a diastolic-first BP, are read back
- **Date/phase:** P7 feedback from the owner's real test.
- **Context:** "ram kodariya me rehta hai use bp hai uski bp 80/140 hai" gave a village and a red `80/140` BP, and no patient: the name slot only accepted known demo names at the start of a sentence.
- **Decision:** accept the first token of a sentence as the name when the sentence has the full "<name> [gaon] <village> me rehta/rehti hai" shape, unless that token is the place or a known village. A BP pair whose first number is smaller (diastolic first) is swapped to systolic/diastolic, marked `loose` with the `bp_order_flipped` reason, and always read back.
- **Why:** a village-only sentence must still not invent a patient, and a worker who says "80/140" means 140 over 80; leaving it invalid and red blocked the visit with no way forward.
- **Consequences:** "Ram Kodariya me rehta hai" yields name Ram (amber, read back) and village Kodariya; "Rampur khurd me rehta hai" stays a place because Rampur is a known village. The swapped BP is spoken as "140 by 80, sahi hai?" so the correction is audible, never silent. The model's BP is normalised the same way, so copying the spoken order cannot make it disagree with a correct rule value.

## D-026: The supplied contract is appended to, never rewritten
- **Decision:** keep the supplied bytes, append an "Extensions" section, and assert the supplied prefix in the test.
- **Why:** judges compare against the original text; clients need one file.
- **Consequences:** `docs/CONTRACT.md` starts with the original bytes; detail lives in `docs/RECORDS_API.md` and `docs/DANGER_API.md`.

## D-025: Summaries are local first, model second
- **Decision:** a deterministic two-sentence Hinglish template always runs; a key upgrades it through `POST /api/summarize`, labelled `rules` or `rules+llm`. Saving waits at most 3 s.
- **Why:** the keyless path is what judges run, and a save must never block on a network call.

## D-024: Cloud speech confidence is `exp(mean(avg_logprob))`
- **Decision:** derive it from `segments[].avg_logprob` when present, otherwise return `null`; never call it per-word confidence.
- **Why:** it is the only number the verbose response carries, and null is honest.

## D-023: The model may add or agree, never silently replace
- **Decision:** agreement sets `llm_rules_agree`; disagreement keeps the rule value with agreement 0; a model-only value is loose, score 0, `llm_only`, capped at 0.74 and floored at amber so it is read back without forcing the keypad.
- **Why:** preserves the product thesis and the red-field invariant; thresholds unchanged.

## D-022: Groq behind `LlmProvider` / `SttProvider`, off by default
- **Decision:** Groq's OpenAI-compatible API, only with `GROQ_API_KEY` and `AI_ASSIST` not `off`. 6 s LLM, 15 s STT, every failure falls back to rules with a status.
- **Why:** no model download or GPU; another provider is configuration later. Model IDs are defaults and overridable.

## D-021: The existing Docker Space was renamed, not replaced
- **Decision:** back up `vssksn/sre-memory-agent`, rename to `vssksn/asha-voice`, upload with `delete_patterns="*"`.
- **Why:** no paid Space needed, and the old project stays in the backup.
- **Consequences:** the old URL is dead; its settings and secrets need a human review (H-11/H-12).

## D-020: The UI moves to neumorphism, with darker status and muted tokens than the brief
- **Date/phase:** after P7, before submission
- **Context:** Team feedback on the Round 2 UI: the dark "Fluid Signal" theme did not read as clean or appealing, and the chrome took space from the visit. The team supplied a Neumorphism (Soft UI) design system and asked for a layout restructure.
- **Options considered:** (a) keep the dark theme and restyle it; (b) adopt the supplied system as written; (c) adopt the supplied system but re-derive the text colours from measured contrast.
- **Decision:** (c).
- **Why:** (a) ignores the feedback. (b) ships unreadable text: measured against `#E0E5EC`, the brief's `--ink-muted` `#6B7280` is 3.82:1 and its `#38B2AC` success teal is far worse, both below AA for normal text. Depth can be soft without making words faint.
- **Consequences:** `--ink-muted` is `#5B6473` (4.72:1), status green is `#176B50` (5.10:1), and the filled accent button uses `#5750D8` (white text, 5.93:1) while `#6C63FF` stays the focus-ring colour. Layout: the tab rail moved into a sticky header, Home became a hero card plus a control panel, and every screen gained the new surface. Fonts are bundled with `@fontsource`, so no runtime font request was added. Measured ratios are in `docs/DESIGN_MIGRATION.md`; `docs/context/17_DESIGN.md` is left untouched as the original brief.

## D-019: Danger rules run again on the confirmed values, before saving
- **Date/phase:** after P7, from the P5 finding
- **Context:** `/api/extract` evaluated the danger rules on the values as first heard. The P5 evaluation measured danger-case recall at 58.3% against a 90% target, because a correction could turn a safe value into a dangerous one and no rule ever saw it (issue #116).
- **Options considered:** (a) evaluate the rules in the browser from the seeded JSON, so it works offline; (b) add `POST /api/danger` and call it once, after verification, before saving; (c) re-run `/api/extract` after verification.
- **Decision:** (b).
- **Why:** (c) re-extracts and re-scores everything, discarding the worker's corrections. (a) duplicates the rule engine in a second language, with two places to keep in step and no shared tests. (b) keeps one implementation, is testable from the API, and the client already has every value it needs. The cost is one small request between verification and saving, and a fallback is required because that moment can be offline.
- **Consequences:** the client gained a `checking` phase; if the call fails it keeps the extraction alerts and continues, so saving is never blocked. Danger-case recall on the expanded scripted test set is **100.0% on 39 cases** — the target is met, and the number is regenerated by `python -m eval.run`, not typed. `docs/EVAL_RESULTS.md`, the README, the deck outline, the demo script and the final report were updated in the same change. Endpoint documented in `docs/DANGER_API.md`; `docs/CONTRACT.md` stays byte-identical.

## D-018: No service worker in the first submission
- **Date/phase:** P4
- **Context:** T4.3 offers an optional minimal service worker caching the app shell.
- **Options considered:** (a) ship one; (b) skip it and keep the IndexedDB queue, which works without it.
- **Decision:** (b), cut.
- **Why:** the worker buys nothing the demo needs. Records already survive a reload through IndexedDB, and the queue flushes on reconnect. A stale cached shell, however, is a real failure to explain in a three-minute video: a judge could load an old build after a fix and see the wrong thing.
- **Consequences:** after a fresh `docker compose up`, the browser always gets the current build. The app needs network for the first load and for extraction, which the README states.

## D-016: `proxy_pass` without a URI part
- **Date/phase:** P0
- **Decision:** `proxy_pass http://api:8000;` with no trailing slash or path.
- **Why:** nginx then forwards the original URI untouched, so `/api/health` reaches the backend as `/api/health`. With a trailing slash it would strip `/api/` and every route would 404.
- **Consequences:** backend routers are mounted with `prefix="/api"`, asserted by `test_health_is_served_under_api_prefix`.

## D-021: Honorifics, surname suffixes and kin phrases are data, not rules
- **Date/phase:** F1 (finale)
- **Context:** Real speech returned `Ji`, `Devi`, `Bhai` and `Didi` as patient names, and "Ramesh ki wife ka BP" named Ramesh.
- **Options considered:** (a) a longer stopword list inside the extractor; (b) a data file with titles, surname suffixes and kin roles, read by a small resolver.
- **Decision:** (b), `backend/app/data/honorifics.json` with `backend/app/nlp/honorifics.py`. Titles are dropped, surname suffixes stay, and a kin phrase returns no name plus `meta.kin_reference`.
- **Why:** a native speaker can extend the lists without touching code, and the invariant ("an address word is never a name") is testable over generated sentences.
- **Consequences:** a kin phrase now costs one read-back inside the cap. The rate is reported in `docs/NLP_RESULTS.md`; it measures templates, not real speech.

## D-022: An inexact rule match loses to the model, but the field stays amber
- **Date/phase:** F1 (finale)
- **Context:** `rukhsana` fuzzy-matched `Sapna` at 0.80 and, because the merge kept the rule value on disagreement, the record named a patient who was never mentioned.
- **Options considered:** (a) keep rules-first always; (b) let the model win every disagreement; (c) let the model win only when the rule match was `loose`, keep the disagreement score of 0.0, and always read the field back.
- **Decision:** (c).
- **Why:** a rule that only matched a shape is weaker evidence than a model that read the sentence, but neither is trustworthy alone. A disagreement must never be silent: 0.0 keeps the field amber and read back, so the worker still decides.
- **Consequences:** with no key the rules stand unchanged. When a key is set, some previously green agreement cases stay amber only if they disagreed, which is the honest outcome.

## D-023: A name must clear 0.9 to replace what was spoken
- **Date/phase:** F1 (finale)
- **Context:** the fuzzy name threshold is 0.80, which is where `rukhsana` matched `Sapna`.
- **Decision:** inside the name resolver, a fuzzy score below 0.9 keeps the spoken words with a zero score, so the field is read back instead of renamed.
- **Why:** inventing a person is worse than asking about one. "Sunitha" still resolves to Sunita (above 0.9); only the marginal matches change.
- **Consequences:** slightly more read-backs for genuinely mispronounced names, which is the product's intended trade.

## D-025: A reason is shown, not read out (PROD-1)
- **Decision:** each read-back item carries `why_hinglish`/`why_en` from a fixed code-to-sentence map; the card always shows the sentence, and speech only happens on an explicit "Kyun?" tap.
- **Why:** the read-back must stay one question. Appending the reason to every spoken prompt doubles its length and slows the visit, which is the cost this product exists to cut; the reason is there when the worker wants it.
- **Order:** when a field has several codes, the most actionable one is shown first (`llm_rules_disagree`, then missing/kin, invalid, ASR, matching, numeral, noise, trend). A field with no code gets a generic sentence rather than an empty line.

## D-026: Calibrate the score, do not move the green line (POL-1)
- **Decision:** an isotonic mapping per field type, fitted on the development split only, is shipped as `app/data/calibration.json` and exposed as `prob_correct`; the status thresholds keep using the raw score, and the mapping is skipped entirely when the file is missing.
- **Why:** the score is a weighted sum, so "0.85" was never "85% right". Calibration makes the number honest (ECE 20.51% -> 6.87% on test) without silently retuning a gate that was frozen before the test run; moving the threshold with it would invalidate the risk-coverage numbers.
- **Groups:** `bp`, `number` (weight, pregnancy, baby age) and `text` (name, village, symptoms, visit kind), with a global curve for groups that have fewer than 25 development points.

## D-027: A trend is a notice, never an alert (PROD-2)
- **Decision:** cross-visit checks are a separate list (`trend_notices`) and a separate reason code, matched only when the normalised name and phonetic village agree; they cannot raise a danger alert or move a field's status.
- **Why:** a change between visits is not a diagnosis, and a system that cries danger on every difference trains the worker to ignore both the notice and the real alert. The worker sees it on the review screen and decides.
- **Thresholds:** BP 30/20, pregnancy down at all or up by more than 3 months, baby age beyond 30 days of the previous date. Clinician assumptions, stated in code, not measurements.

## D-028: A condition belongs to the patient, and a cure removes it (PROD-4)
- **Context:** asking every patient for sugar/BP is wrong for the many who do not have those conditions, and a fixed profile would keep asking about an illness that is over.
- **Decision:** the extractor reads conditions (`diabetes`, `hypertension`, `thyroid`, `stroke`, `heart_attack`) and cure phrases from the note; the server returns `meta.conditions_active` (the profile after this visit) and `meta.conditions_resolved` (cured in this note). A missing sugar is asked only when `diabetes` is active, and a missing BP only when the patient is known to have `hypertension` (or on a first visit, where the ask is skippable). A cured condition is removed from the profile, so it is not asked about again until the note says it is back. A condition that is merely controlled ("sugar control me hai") is not a cure.
- **Why:** the profile is the only honest basis for asking. Episodic illnesses (fever, cough) are deliberately not profiled because repeating them is normal; only chronic conditions persist.
- **Consequences:** a skip records the field and the worker's reason in the visit record (`skipped`) instead of silently dropping the question; a skip without a reason is refused. The next extraction sends the newest saved visit as `prior`, which the server ignores when the name and village do not match.

## D-029: Expected harm is available, the threshold planner stays default (POL-2)
- **Decision:** `HARM_WEIGHTS` in `engine/config.py` (clinician assumptions) and `PLANNER=expected_harm|threshold` in the planner. Expected harm ranks non-green fields by `(1 - P(correct)) * harm`, drops asks below `HARM_THRESHOLD`, keeps red fields unconditional and keeps the cap at four.
- **Measurement:** `python -m eval.planner_compare` on the frozen test split: threshold 8.84% harm-weighted silent error at 2.39 read-backs, expected harm 9.14% at 2.39. Expected harm is therefore not the default; `PLANNER=expected_harm` enables it for a trial, and the acceptance rule is that it becomes default only when a later run is at least as good.
- **Why:** the ticket's condition is measured, not assumed. Shipping the worse ordering because it is newer would trade a real risk number for novelty.

## D-030: Rescore alternatives with a generated-domain n-gram model (NLP-2)
- **Decision:** `app/nlp/ngram.py` trains smoothed bigram/trigram counts from a seeded 600-sentence corpus built from the shipped name, village and symptom lists, and ranks ASR alternatives by `0.45 * ASR + 0.45 * LM + 0.10 * domain plausibility`. The extractor reads the best text and keeps the other texts as the agreement signal.
- **Why:** an alternative that is fluent in this domain is better evidence than one that merely looks like a sentence, and the model costs no dependency, no network and no training run. The corpus is generated, so the result is a simulated comparison.
- **Measurement:** `python -m eval.ngram_rescore` on 90 test-split visit-noise cases: first alternative 61.0%, rescored 61.0%, oracle 61.3%. The shipped path ties the baseline on this split and is 0.3 points under a bound no production system can reach; the table is in `docs/NLP_RESULTS.md` and says it is simulated.

## D-031: A synthetic-corpus perceptron tagger is a cascade tier only (NLP-3)
- **Decision:** `app/nlp/tagger.py` is an averaged structured perceptron with Viterbi over BIO tags NAME/VILLAGE/RELATION/TITLE/O, implemented in-repo with no dependency; `python -m app.nlp.tagger_train --write` regenerates `app/data/tagger_model.json`. The corpus is 1536 seeded sentences from 24 templates, held out by whole template (5 of 24).
- **Why:** the rules remain the source of truth; the tagger exists to fill a missing required field in the cascade (NLP-4), not to replace the extractor.
- **Measurement:** held-out token and entity F1 96.1% (precision 100%, recall 92.5%); name/village entity F1 on the 84 hand-written messy fixtures is 59.5% against 100% for the rules. The gap is why it is only a fallback tier. The corpus is synthetic and both tables say so.

## D-032: The cascade stops at the first tier that settles the required fields (NLP-4)
- **Decision:** `engine/cascade.py` runs the rules always; the tagger only for a missing/non-green required field (name, BP) and only when its span resolves to a lexicon name at 0.9+; the optional model only if the field is still unsettled. `CASCADE_THRESHOLD` raises the settled bar (default green, 0.85). `meta.tiers_used` and `meta.llm_called` are additive.
- **Why:** a transcript the rules already settle must not be sent to a third party, and the tagger must not be allowed to invent a name from a raw span.
- **Measurement:** `python -m eval.cascade` on 30 simulated test-split visits: 66.7% call rate at 0.85 (33.3% never leave the device) at 100% name/BP accuracy for rules+tagger; 100% at 0.95. On 84 messy fixtures the rate is 13.1% at 100% name/BP accuracy. Always-LLM accuracy is not claimed: no key in CI, and the table says so.

## D-033: Corrections stay on the device and return as hints (FED-1)
- **Decision:** an IndexedDB store (`asha-voice-learning`, memory fallback) keeps aliases from corrected spellings, names and villages the worker confirmed, and correction counts by field. It is sent as optional `lexicon_hints`; aliases are applied to the transcript before the rules, and a confirmed name/village only fills a field the rules did not find. A Metrics button forgets the store. Hints are not part of a synced record.
- **Why:** a user correcting the same mispronunciation every visit is the cheapest possible learning, and keeping it local avoids sending a patient's names to a server that does not need them.
- **Measurement:** `python -m eval.learning_curve` over 20 simulated users and recurred spellings: 80.0% accuracy with no hints, 85.0/90.0/90.0/100.0% as 5/10/15/20 aliases are stored. The generator is seeded and shared with the NLP-1 ablation; this is a simulation, not a field study.

## D-034: Federated analytics is opt-in, k-gated and simulated (FED-2)
- **Decision:** `POST /api/fed/report` accepts clipped, Laplacian-noised counts (epsilon 1 in the UI, 1/2/5 in the simulation). `GET /api/fed/lexicon` publishes a key only when at least `k=3` devices report it, with summed counts and the device count. The UI switch is off by default and sends only field counts, never names. There is no secure aggregation and the endpoints do not claim to verify noise.
- **Why:** sharing correction patterns could help the rules, but only if the privacy story is simple and honest. A k threshold plus local noise is the smallest thing that can be described accurately; pairwise aggregation is deliberately out of scope.
- **Measurement:** `python -m eval.federated` with 40 simulated devices, 120 fields, k=3: no sharing publishes 0 keys (0.0% coverage); epsilon 1/2/5 publish 33/34/38 keys (30.8/31.8/35.5% true-key coverage) with 18.2/12.5/0.0% median count error; centralised exact collection covers 100%. Seeded simulation, not a field study.

## D-035: A real-speech benchmark kit, with no number until someone records (BENCH-1)
- **Decision:** ship `tools/benchmark/` as a static recording page, a seeded 100-prompt/10-minute script, and an offline scorer. WER is always reported; field accuracy is reported only when extracted fields are supplied. `docs/BENCHMARK_RESULTS.md` states that no human recordings exist and leaves the measurement table empty.
- **Why:** the project's accuracy numbers are all on scripted or simulated text. A benchmark protocol is useful now; inventing a WER from synthetic prompts would be the exact overclaim the evaluation sections avoid.
- **Measurement:** none, by design. The only verified output is a scorer smoke test (a two-row CSV with one known substitution scored 14.3%, then deleted). Human recordings are a listed open task.

## D-036: Measurements are a registry, and fever requires a temperature (DYNAMIC)
- **Decision:** temperature, heart rate, SpO₂ and breathing rate are defined in `backend/app/data/measurements.json` and loaded by `backend/app/nlp/measurements.py`. Extraction, plausibility, display, planning, answer parsing and field labels all read the same registry, so a new vital is a JSON edit. Temperature is stored in Celsius. An explicit unit is respected and range-checked; a unitless value is converted from Fahrenheit only inside 90-111 and read as Celsius only inside 32-44. The plausible range is 32-44°C. A recorded fever with no temperature adds a non-skippable “Temperature kitna tha?” ask.
- **Why:** dropping a measured temperature because no field existed is a safety-relevant data loss, and adding a Python branch for every vital does not scale. The registry keeps the product honest: unknown measurements are not invented, configured ones are never silently ignored.
- **Behaviour:** the note “sugar 250, BP 140/100, fever 120 degree” records sugar 250 and BP 140/100, and marks the 120°F/°C value **red** rather than converting it to 48.9°C; the worker is asked for the real temperature. The first value per field still wins; repeated readings and time series need a separate representation.
- **Note (OPEN-3):** the original D-036 rule treated any unitless value above 45 as Fahrenheit, which made an impossible 120° look survivable. The bounded inference above replaces that rule.
- **Tests:** `backend/tests/test_measurements.py`, `frontend/src/lib/temperature.test.ts`; 784 backend tests and 174 frontend tests pass.

## D-038: Episodic open illnesses are followed up, and this amends D-028
- **Context:** D-028 says episodic illnesses are never profiled, because a chronic-condition profile and a passing fever are different things. That is still true, but it left a gap: a fever reported today was invisible on the next visit, so the worker had to remember it herself. The fix is a small, expiring state, not a diagnosis.
- **Decision:** `backend/app/data/open_issues.json` defines six episodic problems (`fever`, `cough`, `diarrhoea`, `vomiting`, `wound_infection`, `pain`) with trigger phrases, optional follow-up fields, prompt templates and resolve phrases. An issue is `{code, opened_at, last_asked_at, missing_fields, status}` with `status` in `open | snoozed | resolved`. It travels as additive `prior.open_issues` / `meta.open_issues`, and `meta.open_issues_resolved` names the ones closed by this note.
- **This amends D-028:** episodic illnesses are still not chronic conditions and are never added to `meta.conditions_active`. They are a separate, expiring follow-up list. A resolved issue is dropped; re-mentioning the illness opens a new one. The chronic profile is unchanged.
- **Limits:** at most two open-issue follow-ups per visit, oldest first, inside the existing cap of four and below any red field. A follow-up is skippable only with a reason. Prior state is ignored unless name and village match the current note.
- **Why not a full problem list:** a list that never expires becomes another thing the worker must maintain. An issue that is not re-mentioned or resolved still ages out of the plan because it only produces a follow-up when a required field is missing; the UI chip is the place to close it.
- **Tests:** `backend/tests/test_open_issues.py`; the exact shape is in `docs/CONTRACT.md`.

## D-039: A cure is one large tap, with an icon, a word and an undo (OPEN-2)
- **Context:** once a condition or an open illness was on the record, the only way to close it was to say the right phrase in the next note. On a noisy visit the worker may prefer to tap. The record also has to stay honest: a wrong tap must not silently delete a diagnosis.
- **Decision:** the review screen and every stored record show one chip per chronic condition (*Purani bimari*) and per open illness (*Abhi chal rahi*). Each chip has two large buttons, **Theek ho gaya** (green, ✓) and **Abhi bhi hai** (neutral, ●). Both are at least `--tap-min` (56 px), carry an accessible name that includes the condition ("Theek ho gaya: Bukhar"), and pair colour with an icon and a word, so colour is never the only signal. A cure can be undone for ten seconds from a status message on the same screen.
- **What each button does:** *Theek ho gaya* removes a chronic condition from `conditions_active`, or an open illness from `open_issues`. *Abhi bhi hai* leaves a chronic condition alone and marks an open illness `snoozed`, which skips exactly one visit. The state is written to the device first and `PUT /api/records/{id}` accepts both lists, so the change survives offline and syncs later. Omitting a list leaves it unchanged.
- **Why a generic "delete":** a chip is a claim about a person, and "cured" is the only reason the app currently has for closing one. A delete control would also let the worker erase a condition she merely disagrees with; the undo and the explicit wording keep the record's meaning.
- **Tests:** `frontend/src/components/IssueChips.test.tsx`, `frontend/src/state/visitMachine.test.ts`, `backend/tests/test_records.py`; the API note is in `docs/CONTRACT.md`.

## D-040: The next survey date is a deadline, replayed against later visits (TRACK-1)
- **Context:** the worker asked for a place that shows how many surveys she completed in a period and whose next survey is due. `next_visit` already existed as a field but nothing read it back; a date written on one visit could otherwise sit in the record forever, repeating after the visit it was meant to trigger.
- **Decision:** the **Tracker** tab computes everything on the device from stored visits: total surveys in a 7-day, 30-day, month-to-date or custom range, an *untracked* count for records with no usable identity, and one active deadline per patient. The deadline is `next_visit`, captured or cleared on the Review screen; no new API endpoint or record property is added.
- **Replay rule:** visits are read oldest first and every visit replaces the active date with its own `next_visit`, or clears it when the visit has none. The newest visit therefore owns the deadline. This was corrected after a real test: an 8:23 PM visit scheduled 9 Dec, then a 9:06 PM repeat visit with no date, still showed Sunita as due. The earlier “only clear on or after the deadline” rule kept a reminder for a patient the worker had just seen again. Clearing on any newer visit is simpler to explain and matches what the worker means by “I already did this visit”.
- **Identity:** the normalised full name plus the normalised village, both required. Honorifics and village prefixes are ignored for matching; last names and `devi`/`kumari` are not stripped. A record missing either part is never merged, so same-name/different-village and same-first-name/different-surname stay apart even at the cost of a missed merge.
- **Why device-side:** the tracker has to work with no network, and the records are already there. The count uses the local calendar day of `saved_at`, not a UTC slice, so a visit saved just after midnight in India belongs to the new day.
- **Limits:** it is a demo-scale matcher, not a patient registry; spelling variants that normalisation does not cover remain separate people. The deadline is an operational reminder, not a clinical follow-up order.
- **Tests:** `frontend/src/lib/tracker.test.ts`, `frontend/src/lib/dates.test.ts`, `frontend/src/screens/Tracker.test.tsx`, `frontend/src/screens/Review.test.tsx`, `frontend/src/state/visitMachine.test.ts`; the semantics are in `docs/CONTRACT.md`.

## D-041: Danger rules are track-scoped assumptions, never diagnoses (WF-A3)
- **Decision:** every rule in `backend/app/rules/danger_rules.json` carries `track` (`ANC`, `HBNC`, `GENERAL`), `reviewed_by_clinician: false`, and an explicit rule id. `/api/extract` evaluates with the router's chosen track; `/api/danger` accepts an authoritative `track` for corrected values. A rule only sees fields from its own track, so the mother's BP cannot fire a newborn rule and a newborn temperature cannot fire an ANC rule.
- **Thresholds:** ANC BP ≥140/90, Hb <7.0 g/dL, bleeding, severe headache, blurred vision, and high BP with swelling. HBNC temperature >37.5°C or <35.8°C (99.5°F / 96.5°F), breathing ≥60/min, not feeding, cord pus or redness, and birth weight <2.5 kg as a **risk note** (`severity: "note"`). GENERAL cough ≥14 days, BP ≥140/90, sugar >200.
- **Sources:** none used for these numeric cut-offs. They are illustrative, unreviewed assumptions drawn from the existing demo rule set, not a validated clinical protocol. A clinician must review them before any real use; wording is always “possible danger sign, consider referral as per protocol”.
- **Why duplicates are allowed:** a combined rule (high BP with headache) and the individual rules can both match. That is honest: two signs are present. The UI can group them, but the API must not hide a rule just because another one also fired.
- **Limits:** no diagnosis, no severity triage beyond `alert`/`note`, no guarantee that 108 is available, and no official-programme claim.
- **Tests:** `backend/tests/test_danger_tracks.py` covers below/at/above for every numeric boundary, wrong-track non-firing, the low-birth-weight note, and unreviewed alerts; existing danger/API tests were updated for the now-scoped duplicate alerts.

## D-042: The worker profile and PIN are a convenience lock, not security (WF-D1)
- **Context:** a shared sub-centre phone can expose every stored visit. A local profile and PIN reduce casual exposure, but a 4-digit PIN and unencrypted browser storage cannot protect against someone with the unlocked phone or developer tools.
- **Decision:** first run creates a device-local profile (name, mobile, village, sub-centre) and a 4-digit PIN. Only a random-salt PBKDF2-SHA-256 hash is stored; the PIN is never stored, logged or sent. Later opens require the PIN. Attempts 3, 4, 5… add growing waits up to 15 minutes.
- **Scoping:** visits carry a local `worker_id`, and the app reads records through a worker-scoped store. Patients were already worker-scoped. Records created before the profile existed are assigned to the first profile, never deleted. The worker id and location are stripped from sync.
- **Forgot PIN:** there is no reset. The only path is a two-step, typed **MITAO** confirmation that wipes local records, patients, profile and PIN. It never touches the server and never happens silently.
- **Honest wording:** the setup and lock screens say the PIN is a convenience lock, the prototype data is not encrypted at rest, and this is not a server account.
- **Tests:** `frontend/src/lib/profile.test.ts` (hash/verify, delays, migration, scoping, no local fields on the wire) and `frontend/src/components/WorkerGate.test.tsx` (setup, wrong/correct PIN, typed wipe confirmation).

## D-044: Real accounts scope records on the server (WF-E3)
- **Context:** the local PIN profile kept a shared phone private, but it could not make two devices show the same account, and each deployment had its own records.
- **Decision:** email/password accounts live in the same FastAPI process. Passwords use random-salt scrypt with `hmac.compare_digest`; sessions are opaque 32-byte tokens stored only as SHA-256 digests and expire after 30 days. Records, metrics and quality are filtered by the session's user id. The local 4-digit PIN remains a separate phone lock; it is not sent and cannot read another account.
- **HF as sole backend:** the HF build serves the frontend and API together. A local or APK frontend can set `VITE_API_BASE=https://vssksn-asha-voice.hf.space`; CORS allows the Capacitor and localhost origins. Offline reads come from IndexedDB; the queue pushes to HF when online, and `mergeRemoteRecords` pulls missing account rows into the cache without overwriting a pending local copy.
- **Why server-issued sessions:** a `worker_id`, PIN or mobile number is not authentication. Anyone who knows it could read an account's records. The server must derive the owner from a session, never from a client-supplied field.
- **Password reset (0.4.0):** sign-up returns a one-time recovery code, stored only as a scrypt hash. `POST /api/auth/reset` replaces the password, rotates the code and deletes every session, so the new password reaches every device. No email is sent: there is no mail service, and a reset mail without one would be a lie. An account created before 0.4.0 has no code; an admin sets its password from the admin screen (`POST /api/admin/accounts/{id}/password`), which also drops its sessions. The phone form takes only Indian mobiles: a fixed `+91` prefix and 10 digits starting 6-9.
- **Limits:** no email verification; a stolen session token is a bearer credential. HF's current `/tmp/asha.db` is ephemeral, so accounts and server records reset when the Space is rebuilt or its filesystem is replaced. Enable HF persistent storage or move to a managed Postgres before relying on this for real records. The API is not a substitute for clinical data governance.
- **Tests:** `backend/tests/test_auth.py` (register/login/me/logout, hash-only storage, two-account isolation, sync/metrics scoping); `frontend/src/components/AuthGate.test.tsx`; `frontend/src/lib/syncDown.test.ts`.

## D-043: The PWA caches the shell, never a patient (WF-D2)
- **Context:** a previous release served a stale app shell, and offline support is only useful if a deploy cannot strand the worker on an old bundle.
- **Decision:** `vite-plugin-pwa` generates the manifest and a Workbox service worker. Navigations are network-first with a 3-second timeout and fall back to the last cached shell; hashed `/assets/` files are cache-first. `/api/` is network-only. Audio, transcripts, JSON data and patient paths are never cached. The worker does not skip waiting; the page shows an **Update karein** banner and activates on tap.
- **Why:** a cached API or patient payload would leak across workers and make stale clinical data look current. The network-first shell means a deploy wins when online, while the cache is only the offline fallback.
- **Rollback:** rebuild the previous commit, upload the new Space build; hashed assets and `sw.js` replace the old ones and the update prompt moves clients. The old shell stays only as the offline fallback until activation.
- **Manual check:** install on Android Chrome, open once online, reload offline, deploy a new build, confirm the update banner and that `/api/` is not served from cache.
- **Tests:** `frontend/src/lib/cacheDecision.test.ts`; the production build is checked for `dist/sw.js`, the manifest and the generated precache.


## D-045: The owner console is a separate, metadata-only admin session (WF-E4)
- **Context:** the live Space needed an owner view of who signed up and whether they were using the app, without turning the worker database into an admin account or exposing patient data.
- **Decision:** `/admin` uses `ASHA_ADMIN_EMAIL` / `ASHA_ADMIN_PASSWORD` from the environment, compared in constant time. Admin tokens live in their own table, are stored as SHA-256 digests, and expire after 12 hours. The overview returns account email, timestamps, record/session counts and a short event feed; `activity` stores event names and counts only, never transcripts, names, RCH IDs or locations.
- **Why separate sessions:** a worker account must never be able to become an admin by guessing a URL, and an admin session must not open the worker app or read a worker's records. Reusing the users table would also make the admin email collide with registration.
- **Why metadata only:** the owner needs adoption/activity signals, not clinical review. Selecting record payloads would turn a demo console into a second copy of patient data and break the local-only claim for RCH IDs and precise locations.
- **Limits:** no password reset, MFA, role management or audit export yet; brute-force protection is left to the platform. The HF database is still ephemeral, so the account/event history resets with it.
- **Tests:** `backend/tests/test_admin.py` (disabled without env, wrong credentials, worker token rejected, metadata-only response, logout isolation); `frontend/src/components/AdminApp.test.tsx`.

## D-046: The second Space is the semantic tier, on the multilingual checkpoint
- **Context:** widening history past BP and sugar needs a semantic extractor that reads Hinglish and Devanagari, and the app must keep working when that extractor is unavailable. A separate Space already existed but was a paused Gradio demo for an unrelated project.
- **Decision:** repurpose that Space instead of creating a third one (creating a compute Space returns 402 without PRO). It is renamed `vssksn/intellicredit-openenv` -> `vssksn/asha-voice-gliner`, rebuilt as Docker + FastAPI on CPU Basic, and loaded with `fastino/gliner2.5-multi-v1` pinned at revision `7b005274e82da37dcf1f5fd9d6a2ef413c6a004c`. `X-API-Key` is required on `/warm` and `/extract`, torch threads are pinned to 2, there is one worker and an 8s inference budget.
- **Why the multilingual checkpoint:** `gliner2.5-small-v1` and `gliner2.5-base-v1` are English-only, so they cannot read the transcripts this product receives. Going smaller would have been cheaper and useless.
- **Why a separate Space:** model load is 16s and inference competes for the same two vCPUs as the web server. Keeping it out of the main Space means a slow extractor cannot delay a visit.
- **Measurement:** warm p95 478ms wall (202ms server), 3 concurrent p95 1,189ms, load 16.3s, peak RSS 2,889MB. Both gate thresholds passed, so no quantization and no smaller model. Details in `docs/GLINER_BENCH.md`.
- **Limits:** CPU Basic sleeps after 48h idle, so a keepalive is required. The endpoint is public but key-protected, and the backend strips phone and RCH-style digit runs before sending text. The key is held server-side and is never in the repo.

## D-047: The helper is a closed-book assistant, with its own key and limits (CHAT-1)
- **Context:** workers ask where a control is, what a screen means, and what happens offline. The Help page answers that once, in screenshots; a question in the moment still had no answer. A general model on a public Space is also an open invitation to write code and do homework on the owner's bill.
- **Decision:** `POST /api/chat` carries the app's own notes in the system prompt and a closed refusal list. It answers only about this app, in Hindi, English or Hinglish, and says plainly when the answer is not in its notes. The model gets the last 8 turns, the screen name, the flow step and the field being asked — nothing else. A code, homework, key, prompt-theft or role-change request is refused by a local pattern match before any call, and a reply that still contains a code block is replaced with the same plain refusal.
- **Why its own key:** `GROQ_CHAT_API_KEY` can be capped or revoked without touching extraction or speech. Unset, it falls back to `GROQ_API_KEY`; with neither, the helper answers from built-in text, so the button is never dead.
- **Why a separate cap:** a chat turn is cheap but conversational, so it gets 10 per client per minute and 300 a day by default (`AI_DAILY_CHAT_CAP`), apart from the extraction and speech windows.
- **Placement:** the launcher is a labelled pill at the bottom-right with a Lucide chat icon, not an emoji. A floating dot in the header looked like decoration and read as an emoji; a pill with words reads as a chat. The app reserves the strip it sits in, so the last card can scroll clear of it, and the panel stops below the sticky header so its close control is always reachable.
- **Speech:** input reuses `POST /api/transcribe` with the current language; output uses the browser voice. The helper adds no new audio path and no new upload.
- **Limits:** no conversation is stored server-side, so the panel is the only memory. The notes are a summary of documented behaviour, not a live read of the database, and the helper cannot see a patient's record.
- **Tests:** `backend/tests/test_chat.py` (keyless text, Hindi and English answers, screen context, refusal before any call, fenced reply replaced, per-minute and daily caps, input bounds); `frontend/src/components/ChatWidget.test.tsx` (open and close, request body, language).

## D-048: Two engines on one clip, and only the disagreement is shown (STT-2)
- **Context:** Chrome's recogniser and Whisper both mishear a name, and each does it differently. A wrong name is amended at decode time, so the spoken name no longer exists in the text and no later step can repair it. "Ram Shukla" arriving as "Rahul" was the reproduced case.
- **Decision:** while the browser recogniser hears the visit, a second silent `MediaRecorder` keeps the same clip. On Done the clip and the browser transcript go to `POST /api/transcribe`; the server reads the patient's name from both transcripts with the same extractor and returns `name_check`. When the two names differ, Review shows both, side by side, and asks which one is right. Every other case behaves exactly as before.
- **Why only the name:** it is the one field the worker cannot check against a number or a symptom word, and it is the field a wrong guess writes into every later record. Comparing whole transcripts would flag ordinary word differences the worker cannot act on.
- **Why the worker decides:** neither engine can be trusted more. A prior-name guard that silently keeps the stored name was rejected: a new patient at the same household would be recorded under the old name.
- **Cost and failure:** one extra transcription per visit, inside the existing per-client and daily caps. Without a key, or if the second capture is refused, nothing is recorded, nothing is sent and the browser path is unchanged. A failed check is silent.
- **Limits:** the comparison is as good as the two readings. If both engines agree on the same wrong name, the check passes and cannot say so. Names in Devanagari are compared as words, not sounded out.
- **Tests:** `backend/tests/test_ai_limits.py` (same name, different name, honorific-only difference, no text means `name_check: null`); `frontend/src/screens/Review.test.tsx` (both names shown and picked, silence when they agree).
