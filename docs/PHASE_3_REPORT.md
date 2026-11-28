# Phase 3 report: the voice flow

**Status:** complete. A stranger can speak (or tap a sample) and reach a saved record
without touching a keyboard or a config file.

## Acceptance

### A3.1 Samples a, b and c run end to end against the real backend

Driven through Chrome by `scripts/browser_check.mjs` against `docker compose up`, not
by eye and not against mocks:

```
--- Sunita
  questions asked: ['BP 150 by 100, sahi hai?']
  danger: Khatre ka sanket ho sakta hai. Kripya protocol ke anusaar refer karne ...
  saved: True
  fields: [('Naam','Sunita','Pakka'), ('Gaon','Rampur','Pakka'), ('Mahine','7','Pakka'),
           ('BP','150/100','Check karein'), ('Lakshan','headache','Pakka')]
--- Meena
  questions asked: ['10 din ka bachcha, sahi hai?']
  danger: Khatre ka sanket ho sakta hai. ...
  saved: True
--- Kavita
  questions asked: ['BP 120 by 80, sahi hai?', 'Vajan 55 kilo, sahi hai?']
  danger: (none)
  saved: True
```

| Sample | Fields | Asked back | Danger | Saved |
|---|---|---|---|---|
| a | 5 | 1 (BP) | yes | yes |
| b | 3 | 1 (baby age) | yes | yes |
| c | 4 | 2 (BP, weight) | no | yes |

Only non-green fields are read back, and the plan never exceeds the cap of 4.

### A3.2 Every F9 failure path has a visible message

| Path | What the worker sees | Where |
|---|---|---|
| mic denied | "Microphone band hai. Browser settings mein allow karein, ya sample ya typing use karein" | reducer test `explains a denied microphone` |
| speech unsupported | "Is browser mein awaaz support nahi hai. Sample ya typing use karein", mic disabled, samples and typing enabled | test `explains that this browser has no voice support` |
| backend down | "Server se connection nahi bana. Sample ya typing se try karein"; nothing is fabricated, the review never appears | test `never fabricates a result when extraction fails` |
| silence 4 s | "Awaaz saaf nahi aayi. Phone paas laakar dobara boliye"; two in a row returns to the samples | tests in `listening failures` |
| empty or junk transcript | "Is awaaz se koi field samajh nahi aaya. Dobara bolein, ya sample try karein" and a retry, never an empty Continue (#103) | test `explains an empty result` |
| invalid numbers | field is red with "Galat?" plus icon, and cannot be saved until confirmed, corrected or keypad-entered | backend plausibility tests, reducer test `refuses to save a red field` |

### A3.3 `npm test`, `npm run lint`, `npm run build`

```
$ cd frontend && npm run lint
> eslint .
(no output, exit 0)

$ cd frontend && npm test
 Test Files  6 passed (6)
      Tests  101 passed (101)

$ cd frontend && npm run build
✓ built in 977ms
```

101 tests: 42 reducer transitions, 17 speech helpers, 9 app flow with mocked fetch,
7 keypad component, 12 keypad rules, 6 API client, plus the rest.

### A3.4 Design checks DS1 to DS7

| Check | Evidence |
|---|---|
| **DS1** 360px shows hero, headline, mic and banner without scrolling the mic off screen | measured: banner 24..54, headline 78..166, mic 274..434, viewport 800 |
| **DS2** contrast | measured, see table below |
| **DS3** status by icon and word, not colour | `docs/screenshots/review-greyscale.png`: "Pakka" with a check, "Check karein" with a question circle, both readable with no colour |
| **DS4** fonts render offline, Devanagari included | fonts are bundled by Vite; no runtime request. Devanagari checked on the Hindi toggle |
| **DS5** reduced motion | base.css and an explicit `.ring { animation: none }`; the word "Listening" carries the state |
| **DS6** at most 3 blurred elements per screen | measured via computed `backdrop-filter`: review 0, verify 0, danger 0, saved 0. Review cards were five blurred elements and are now solid with the same shadow |
| **DS7** danger banner red with white text, never yellow | `docs/screenshots/danger-390.png`: `#B91C1C` with white text and the alert icon |

Contrast, computed from the tokens with the WCAG relative-luminance formula:

```
 19.80  white on void (body text)
 17.93  white on surface (cards)
 15.93  black on shout (hero, buttons)
  6.47  white on danger banner
 12.33  white #CCCCCC on void (80% secondary text)
 10.29  green badge on surface
  7.92  orange badge on surface
  6.48  red badge on surface
```

Everything clears 4.5:1 for body text and 3:1 for large text, with the tightest pair at
6.47:1.

## What was built

| Task | Outcome |
|---|---|
| T3.1 | `useSpeechRecognition`; 2 s silence ends listening, 4 s of nothing is a failure |
| T3.2 | `useSpeechSynthesis`; falls back to large on-screen text when no voice exists |
| T3.3 | typed client; mocks only under `VITE_USE_MOCKS=true` |
| T3.4 | pure reducer, shipped alone |
| T3.5 | Home, Listening, Review, Verify, Keypad, Danger, Saved |
| T3.6 | every F9 path above |
| T3.7 | 56px targets, 3px focus rings, `aria-live`, 360px, no uppercase on Devanagari |
| T3.8 | reducer, keypad, client and sample-flow tests |
| T3.9 | `17_DESIGN.md` applied; screenshots in `docs/screenshots/` |

## Three bugs the phase surfaced

1. **A reactive effect that reloads the page.** My own screenshot harness called
   `setViewport` before every capture, which reloads; five "different" screenshots came
   back byte-identical. Caught only because the file sizes matched.
2. **`innerText` is uppercased by CSS.** The flow checker looked for "Sawaal" and never
   found "SAWAAL", so the verify screen looked broken when it was fine. The checker now
   compares case-insensitively.
3. **`exactOptionalPropertyTypes` vs optional props.** Lint and tests passed while `tsc`
   failed in CI, because only `npm run build` compiles. Now a rule in `AGENTS.md`.

## Honest limitations

- **The microphone path itself is not tested by me.** Headless Chrome has no audio input.
  Everything after the recogniser's result is covered; real capture needs a person (H-4).
- **Storage is `localStorage`, not IndexedDB**, and there is no sync queue. The Saved
  screen is truthful about what happened; P4 adds the queue and makes the pending pill
  a real promise.
- **The speech prompt has no end-of-utterance hook exposed by the hook**, so the UI
  enables the answer buttons immediately rather than after the audio finishes. The
  question is always on screen, which is the accessible path anyway.
- **Thresholds are untuned.** P5 owns that on a dev split.
- The Hindi copy in `devanagari.json` still needs a native review (H-2), and the danger
  wording a clinician's glance (H-3).

## Tags

`phase-3-done`
