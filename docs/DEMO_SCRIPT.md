# Demo script (3 minutes, hard limit)

Recorded by a human on Chrome, on a laptop or phone, against `docker compose up --build`
on a machine that is not the dev machine if possible. Nothing in this script is a claim
the app cannot show live.

## Before recording

1. `docker compose up --build` → wait for `http://localhost:8080` to load.
2. `docker compose down -v` first if you want a clean Metrics tab (old records persist in
   the volume, which is correct behaviour but makes the numbers look odd mid-demo).
3. Chrome, microphone permission granted, notifications off, one tab, bookmarks hidden.
4. Have a second terminal ready with `docker compose up --build` scrolled to the top.
5. Rehearse the misheard number once: you need to know which sample produces an amber
   field so the read-back is not a surprise.

## Timeline

| Time | Screen | Say |
|---|---|---|
| 0:00-0:20 | Title slide, then the app's home screen | "An ASHA worker writes around thirty visit notes a day. When a number is misheard, the note is wrong and nobody finds out. ASHA-Voice reads back only the fields it is unsure about, so the wrong number is caught at the visit, not at the audit." |
| 0:20-1:20 | New visit → tap sample (a) → record card | "This is a real Hinglish sentence, spoken into Chrome." Show the fields arriving: name, months, blood pressure, symptoms, village. "Every field has a status. Green is accepted without asking. Amber and red get read back." Tap through: the app speaks **only** the blood pressure. Answer by voice: "haan". Show the saved card. |
| 1:20-1:55 | Sample with the noisy toggle, or say a number indistinctly | "Suppose the recogniser hears fifty instead of fifteen." The app asks. Correct by voice: "nahi, pandrah". Show the corrected card. "The gate caught an uncertain number instead of saving it silently." |
| 1:55-2:20 | Danger banner → airplane mode → save → Sync now | "High blood pressure with a headache raises a seeded rule. It assists; it never diagnoses." Turn off the network, save a visit: "saving works offline; it queues." Turn the network back on, press **Sync now**: "and the queue drains." |
| 2:20-2:45 | Metrics tab, then `docs/EVAL_RESULTS.md` | "Every number here is computed from the stored records on this device and from the server. And the evaluation: silent errors went from 40 percent to 12 percent, at about 3.6 read-backs per visit." Say the caveat out loud: "these are simulated recognition errors, not field results." |
| 2:45-3:00 | Terminal: `docker compose up --build` → app | "One command, no keys, no accounts." Cut. |

## Do not say

- "per-word confidence" or "the model tells us how sure it is of each word". We score
  extracted candidates against the transcript, alternatives and plausibility.
- "fully offline". Saving and the queue work offline; extraction needs the backend. If
  the API is unreachable, say "a limited digit-only fallback, not full extraction".
- "clinically validated" or "diagnoses". The 100% danger recall is from a simulation on
  39 scripted cases: say "simulated" when you say that number.
- Any accuracy number that is not in `docs/EVAL_RESULTS.md`.

## If the microphone fails on the day

Chrome on a locked-down laptop sometimes blocks the microphone. Keep the recording:

1. Tap the sample button instead of speaking — the gate, the read-back and the danger rule
   all run on the same text.
2. Answer the read-back with the on-screen yes / no buttons.
3. Say plainly: "the microphone is blocked on this machine; the typed path produces the
   same screens."

Do not fake the microphone. A judge who spots it has caught the one thing this project is
about.

## After recording

- 3:00 maximum; check the runtime on the uploaded file, not in the editor.
- Upload unlisted or public to YouTube. Paste the link into the submission form.
- Keep the raw recording until the submission is confirmed.
