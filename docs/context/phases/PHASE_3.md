# PHASE 3: Frontend flow and dialogue state machine (about 6 h)

**Goal:** the full voice flow in the browser, against mocks first and the real backend after Phase 2.
**Inputs:** `06_API_CONTRACT.md`, `07_ENGINE_SPEC.md` sections 7 and 8.

## Tasks
- [ ] T3.1 `useSpeechRecognition`: `SpeechRecognition` or `webkitSpeechRecognition`; `hi-IN`/`en-IN`; interim results; `maxAlternatives=3`; collect alternatives and the utterance confidence; stop after 2 s silence; 4 s no-speech timer; detect unsupported and permission denied.
- [ ] T3.2 `useSpeechSynthesis`: pick a `hi-IN` or `en-IN` voice if present; otherwise show the text large on screen.
- [ ] T3.3 Typed `api/client.ts` for extract and answer; mock mode only when `VITE_USE_MOCKS=true`; default build calls the real API.
- [ ] T3.4 Pure reducer state machine per `07_ENGINE_SPEC.md` section 7, exhaustive vitest tests.
- [ ] T3.5 Screens: Home (mic, language toggle Hindi/English/Hinglish default Hinglish, three sample buttons, Quiet/Noisy toggle, online chip, banner), Listening (pulsing ring, live transcript), Review card (label, value, colour badge, confidence), Verify (large question, speaker button, Haan/Nahi, mic for answer), Keypad, Danger banner, Saved.
- [ ] T3.6 Fallbacks: speech unsupported or mic denied shows a banner and enables samples and typing; backend down shows a clear message and keeps the sample and typed-input controls visible; never fabricate extraction results when the backend is unreachable.
- [ ] T3.7 Accessibility: 56px targets, contrast, aria-live, 360px layout.
- [ ] T3.9 Implement `17_DESIGN.md`: `tokens.css`, `base.css`, `components.css`; hero, giant mic button, glass cards, status badges (icon + word + colour), danger banner, keypad pills; self-hosted fonts; reduced-motion support.
- [ ] T3.8 Tests: reducer (all transitions), keypad component, API client, sample-button flow with a mocked fetch.

## Acceptance
- [ ] A3.1 With the real backend, samples a, b and c run end to end; only non-green fields are read back; max 4.
- [ ] A3.2 Every failure path in `03_TARGET_FINAL_STATE.md` F9 has a visible message.
- [ ] A3.3 `npm test`, `npm run lint`, `npm run build` pass.
- [ ] A3.4 Design checks DS1 to DS7 in `17_DESIGN.md` pass; record the contrast check and a greyscale screenshot note in the report.
## Human step
A person must test the real microphone on Chrome and copy real transcripts into `tests/fixtures/real_chrome_transcripts.json` (see `15_HUMAN_TASKS.md`).
