# Live demo (Hugging Face Space)

**Direct URL:** <https://vssksn-asha-voice.hf.space/>
**Space page:** <https://huggingface.co/spaces/vssksn/asha-voice>
**SDK:** Docker · **Port:** 7860 · **Hardware:** `cpu-basic` · **Visibility:** public

This is a convenience copy. The submission is the GitHub repo, which runs with
`docker compose up --build`.

Open the **direct** `*.hf.space` link, not the huggingface.co wrapper page: inside that
wrapper the page is in an iframe, and Chrome may refuse the microphone there.

## What it is

The same backend and the same built frontend as this repo, in one container. FastAPI
serves `/api/*` and, because `ASHA_STATIC_DIR` is set, also serves the built app from
`/`. In `docker compose` that variable is unset and nginx keeps serving the frontend.

## Known limits

- **Free CPU sleeps when idle.** The first load after a quiet period can take up to a
  minute while the container starts. Reload once if the first request times out.
- **Server-side records reset on restart.** SQLite lives at `/tmp/asha.db`, the only
  writable path on the platform. Records saved in the browser stay on that device and
  can be synced again.
- **Speech recognition is the browser's, not the server's.** Chrome on desktop or
  Android is what has been tested. It is not claimed to work on every device.
- **No API keys or paid services are required.** Workers create an email/password
  account in the browser. The owner console at `/admin` is disabled until the Space has
  `ASHA_ADMIN_EMAIL` and `ASHA_ADMIN_PASSWORD` set as secrets; see the README.
- The old `vssksn/sre-memory-agent` URL stopped working when the Space was renamed.

## Redeploy

```bash
bash scripts/build_space.sh                 # assembles build/space (gitignored)
docker build -t asha-space build/space      # optional local check
docker run --rm -p 7860:7860 asha-space     # http://localhost:7860

python -c "
from huggingface_hub import HfApi
HfApi().upload_folder(repo_id='vssksn/asha-voice', folder_path='build/space',
                      repo_type='space', commit_message='Deploy ASHA-Voice live demo',
                      delete_patterns='*')
"
```

`delete_patterns="*"` removes files from the previous app that are not in
`build/space`, in the same commit. Deploy once; do not deploy on every merge.

## Verification recorded at deploy time

Measured against the live URL, not locally:

```
GET  /api/health  200  {"status":"ok","version":"1.0.0"}
GET  /            200  contains "ASHA-Voice"
GET  /assets/index-*.css  200
POST /api/extract  a → 200 fields=[name, village, pregnancy_months, bp, symptoms]
                           asked=[] danger=[preg_high_bp_headache]
POST /api/extract  b → 200 fields=[name, visit_type, baby_age_days, symptoms]
                           asked=[bp, temp_c, visit_type, symptoms]
                           danger=[newborn_not_feeding_fever]
POST /api/extract  c → 200 fields=[name, pregnancy_months, bp, weight_kg]
                           asked=[] danger=[]
POST /api/extract  “sugar 250, BP 140/100, fever 120 degree”
                   → 200 temp_c red at 120 (not 48.9°C), with sugar and BP
POST /api/extract  “bukhar” without a temperature
                   → 200 asked=[bp (skippable), temp_c (not skippable)]
POST /api/answer   field=temp_c, “102” → value=38.9, display="38.9°C"
```

Sample b now asks for the missing temperature (`temp_c`) because the newborn has a
fever. The 0.6.0 deployment was `finale` at commit `a0a6be2`, version **0.6.0**
(Space revision `f315f41`).

0.6.0 adds the two-engine name check. Live check after the upload: `/api/health`
returned `{"status":"ok","version":"0.6.0"}`. The endpoint was checked locally with
both readings of one clip: the same name returned `agree: true`, and "Ravi" against
"Ram" returned both names with `agree: false`. The Review card itself was not viewed
in a browser with a real microphone; that needs one spoken visit on Chrome.

The 0.6.0 deployment with the meter was `finale` at commit `db81ecc`, Space revision
`0a63ed0` (the version number did not change then; only the frontend and the docs did).
It adds the level-3 data-flow diagram to the README and a blue microphone level
meter under the ring on the Listening screen. Checked live after the upload: `/api/health`
returned `{"status":"ok","version":"0.6.0"}`, `/` returned 200 with bundle
`/assets/index-Dhd2GXPn.js`, and that bundle contains the `.mic-wave` styles.
`POST /api/extract` with "Ravi, 3 mahine pregnant, BP 140/100, sar dard" still returns
fields with the headache danger sign. The meter was measured on this URL in headless
Chrome with a fake microphone: the five bars sat at 8 px, then rose to a 21 px peak
(93 px total), between the ring and "Sun raha hoon" at both 390 px and 1280 px wide.

Current deployment: `finale` at commit `841eda4`, Space revision `353c3ae`, version
**1.0.0**. This is the submission build: the version moved in the health contract, the
frontend package and the Android build. `/api/health` returned
`{"status":"ok","version":"1.0.0"}` and the Space reported `RUNNING` on that revision.

This rebuild removes the "Demo only. Not medical advice." line from the home hero, the
mid-visit footer and the admin page. Checked live after the upload: `/api/health` still
reports **0.4.0**, `/` returns 200, and the served `/assets/index-DVaQ-ro3.js` bundle no
longer contains that string.

0.5.0 adds the in-app helper. Live check against this URL with throwaway accounts:
`GET /api/capabilities` returned `chat: true` (the helper falls back to
`GROQ_API_KEY` until a separate `GROQ_CHAT_API_KEY` secret is added), and
`POST /api/chat` answered in all three languages through the model — English,
Hindi (Devanagari) and Hinglish — with `engine: groq-chat`. A code request and a
prompt-theft request both returned `engine: guard`, `llm_status: blocked`, with no
upstream call. The first answer contained markdown emphasis (`**Speak**`), which the
panel would show as stars; `clean_reply` now strips backticks, asterisks and hashes,
and the re-check returned plain text with no `*` or `#`.

The Space secrets now include **`GROQ_CHAT_API_KEY`** when the owner adds it. Until
then the helper uses the existing `GROQ_API_KEY`; with no key at all it answers from
built-in text and reports `engine: rules`.

0.4.0 adds password recovery. Live check against this URL with a throwaway account:
`POST /api/auth/register` returned a `recovery_code`, `POST /api/auth/reset` returned
200 with a different code, the old password then returned 401, the new password 200, and
the token issued before the reset returned 401. No mail is sent; the 8-character code
shown at sign-up is the proof. Accounts made before 0.4.0 have no code, so an admin sets
their password from `/admin` (`POST /api/admin/accounts/{id}/password`), which also ends
their sessions. The profile form now stays inside its card at a 30 px boosted font, and
the phone field is a fixed `+91` plus 10 digits starting 6-9.

0.3.1 added the **Under the hood** tab, which runs the example sentence with
`trace: true` and shows each real call — method, URL, HTTP status, latency and the
payloads, including the GLiNER Space. Verified live: `rules 2 ms · gliner 200 in
300 ms (3 proposals, 1 conflict) · llm 1,300 ms · plan · danger`.

The semantic tier is **enabled on this deployment** (`GLINER_URL` and
`GLINER_API_KEY` are set as Space secrets), so every visit now calls
`vssksn/asha-voice-gliner` in parallel and pays roughly 0.44 s for it. It is still
optional code: remove the two secrets and `meta.gliner_status` returns to
`disabled` with no other change. Measured result and the reason it was originally
off: `docs/EVAL_HISTORY.md`.
The served CSS contains the mobile install-dialog fix, local audio queue styles, the
login language switch and the new A-pulse brand. `/icon.svg`, `/icons/favicon.ico` and
`/admin` all returned 200 in the deploy check.

The Metrics transparency panel was verified against this URL at 1280×900 and 390×900:
the dialog is 920px wide on desktop and 370px on mobile, Escape closes it, and the
390px document has no horizontal overflow. The panel shows 0 reporting devices and 0
published keys on this fresh Space; that is the in-memory simulation, not real workers.

The stress-hardening build returns a clean JSON 422 for `asr_confidence: NaN` (it used to
be a 500/hang); the full local report is `docs/STRESS_TEST_REPORT.md`.

## Android APK

- Latest download: <https://github.com/1919-14/ASHA-Voice/releases/latest/download/asha-voice.apk>
- Release: `apk-1.0.0`, title **ASHA-Voice 1.0.0**, built by Android APK run
  `49091880854` from `finale` at `841eda4` (tag `apk-1.0.0`). `versionCode` 6,
  `versionName` 1.0.0. The APK manifest was read out of the file: it names 1.0.0 and
  not 0.6.0.
- Size: 5,844,802 bytes. SHA-256:
  `153586e5f657b499e2c8dfa3e2ad3503fd4766a49159c7938da7f13eacf53968`.
  The `releases/latest` download URL was downloaded again after publishing and returns
  these same bytes.
- Every earlier release is kept untouched (`apk-0.6.0`, `apk-0.5.0`, `apk-0.4.0`,
  `apk-0.3.1`, `apk-0.3.0`, `v1.0.0-demo`); this one is marked latest, so the download
  URL above now serves 1.0.0.
- The APK contains `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `ACCESS_COARSE_LOCATION`
  and `ACCESS_FINE_LOCATION`.
- Because the app is a PWA, an installed browser copy can keep an old bundle until the
  service worker updates; a hard reload (Ctrl+Shift+R) forces the 1.0.0 assets.
- It is a debug APK; Android asks for "install unknown apps" permission. It is not a
  Play-Store build.

## Backup of the previous Space

Before the rename, the old repository was downloaded with
`hf download vssksn/sre-memory-agent --repo-type space --local-dir ../space-backup`
(170 files, 2.3 MB). It is outside this repo and must not be committed. The old Space's
settings, secrets and variables were left untouched; a human should review them.

## What a human still has to check

- The microphone on the direct URL, on an Android phone in Chrome and on a laptop.
- That the page comes back after the Space has slept.
- Any public links that still point at `sre-memory-agent` (résumé, GitHub profile,
  LinkedIn).
- Whether to put this URL in the optional live-link field of the submission form.
