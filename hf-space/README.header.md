---
title: ASHA-Voice
emoji: 🎙️
colorFrom: indigo
colorTo: purple
sdk: docker
app_port: 7860
pinned: false
license: mit
---

# ASHA-Voice — live demo

Speak an ASHA home visit in Hinglish or Hindi; the app extracts the fields and reads
back **only** the ones it is unsure about — four questions at most — before saving.
A working answer to the silent-error problem in handwritten visit notes.

**This is a convenience copy of a hackathon project. Demo only. Not medical advice.**

The source, the evaluation and the one-command local setup are on GitHub:
<https://github.com/1919-14/ASHA-Voice>

## What to try

1. Tap one of the three sample visits — no microphone needed.
2. Look at the record card: green fields are accepted, amber and red are read back.
3. Answer "Haan" (yes) or correct the value; the danger rule fires on sample (a).
4. Records and Metrics tabs show what was saved on this device and on the server.

## Limits, stated honestly

- Speech recognition uses the **browser's** recogniser: Chrome on desktop or Android.
  Open the direct `*.hf.space` link, not the Hugging Face wrapper page, or the
  microphone may be blocked inside the iframe. It may work on other browsers; it is
  not claimed to.
- Extraction runs on this Space's CPU. Free CPU sleeps when idle: the first load after
  a quiet period can take up to a minute.
- Server-side records live in SQLite under `/tmp`, so **they reset when the Space
  restarts**. Records saved in the browser stay on that device and can be re-synced.
- No API keys or paid services are required. Create an email/password account in the
  browser; the owner console at `/admin` is enabled only when the Space has
  `ASHA_ADMIN_EMAIL` and `ASHA_ADMIN_PASSWORD` set as secrets.

## Reproduce locally

```bash
git clone https://github.com/1919-14/ASHA-Voice
cd ASHA-Voice
docker compose up --build        # http://localhost:8080
```
