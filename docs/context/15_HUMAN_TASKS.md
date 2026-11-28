# 15. Human tasks (things an agent cannot do)

Owners: **Sai** (tech lead) and **Ram sir** (product, validation, deck, pitch).

## Before and during the build
- [ ] Before starting the agent: run `gh auth status` and confirm the repo name `asha-voice` is free under your account. (Sai)
- [ ] Confirm direction (ASHA-Voice) and the one open team place before the final submit. (Sai and Ram)
- [ ] Capture 20 to 30 real Chrome transcripts by speaking sample and varied utterances in Hindi, Hinglish and English (quiet and noisy); save them in `backend/tests/fixtures/real_chrome_transcripts.json` as `{"text": "...", "alternatives": [...], "asr_confidence": 0.0, "lang": "..."}`. (Sai/Ram)
- [ ] Have a Hindi speaker review `data/hindi_numbers_seed.json`, symptom synonyms and the Devanagari mappings. (Ram)
- [ ] Ask an ASHA or ANM contact two or three questions (what do you write after a visit, which fields cause mistakes, would you trust a phone to write for you) and note answers for the deck. (Ram)
- [ ] Have a health professional glance at the danger rule wording if possible. (Ram)
- [ ] Write 25 realistic scripted visit utterances for the evaluation dataset or review the generated ones. (Ram)
- [ ] Use Wispr Flow to dictate prompts, notes and docs; record plain Flow dictation of the test utterances if you want a real baseline. (Both)

## Testing on real devices
- [ ] Test the full flow with a real microphone on Chrome (laptop and Android phone), quiet and noisy. (Sai)
- [ ] Test airplane mode save then reconnect sync. (Sai)
- [ ] Ask a friend to clone the repo on another machine and run `docker compose up --build`. (Sai)

## Deliverables
- [ ] Record the demo video using `docs/DEMO_SCRIPT.md`; upload to YouTube (public or unlisted). (Sai/Ram)
- [ ] Build the deck PDF with real text covering the four required points, using `docs/DECK_OUTLINE.md` and only true facts and numbers from `docs/EVAL_RESULTS.md`. (Ram, with Sai)
- [ ] Optional: publish a live link. (Sai)
- [ ] Make the repo public; verify logged out. (Sai)
- [ ] Submit the form once, from the lead account, by Monday 30 Nov afternoon. (Sai)

The agent appends any additional human needs to `docs/HUMAN_TASKS.md`.
