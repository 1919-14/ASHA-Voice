# Live demo report: Hugging Face Space

**Issue:** #122 tracking `[LIVE-1]` · **URL:** <https://vssksn-asha-voice.hf.space/>
**Status:** RUNNING, verified at deploy time. Optional: failure here would not block the
submission.

## What was built

1. **Opt-in static serving in FastAPI.** `ASHA_STATIC_DIR` unset (the compose default)
   leaves routing exactly as before. Set to a directory containing `index.html`, the app
   mounts `/assets` and falls back to `index.html` for client routes, registered after
   every `/api` router. `/api/...` is never answered with the SPA: a missing endpoint
   stays 404. Five tests in `backend/tests/test_static.py` cover both modes, the API 404,
   a client route, and a directory that does not exist.
2. **`hf-space/`** — a two-stage Dockerfile (Node builds the frontend, Python runs
   uvicorn on 7860 as uid 1000, SQLite at `/tmp/asha.db`) and `README.header.md` with the
   Space YAML, the link back to GitHub and the limits.
3. **`scripts/build_space.sh`** — assembles `build/space/` (gitignored) from
   `hf-space/`, `backend/app`, `backend/requirements.txt` and `frontend/` without
   `node_modules`/`dist`. It refuses to finish if the tree looks like it contains a token.

The default two-container setup is untouched.

## Deploy sequence, with real results

| Step | Result |
|---|---|
| `gh run list --branch main` | latest run `completed success` |
| `hf auth whoami` | `vssksn` |
| Backup `hf download ... --local-dir ../space-backup` | 170 files, 2.3 MB |
| Rename `move_repo(vssksn/sre-memory-agent → vssksn/asha-voice)` | ok |
| `space_info` after rename | sdk `docker`, private `False`, host `https://vssksn-asha-voice.hf.space` |
| Local image `docker build -t asha-space build/space` | built |
| Local run on 7860 | health 200, home 200, CSS 200, `/api/nope` 404, all three samples 200 |
| `upload_folder(..., delete_patterns="*")` | ok |
| Runtime stage | `RUNNING_BUILDING` → `RUNNING_APP_STARTING` → **RUNNING** in about 30 s |
| Live `/api/health` | `200 {"status":"ok","version":"0.1.0"}` |
| Live `/` | contains `ASHA-Voice`; `/assets/index-CWCA9a4_.css` 200 |
| Live samples | a: bp read back, `preg_high_bp_headache`; b: baby age read back, `newborn_not_feeding_fever`; c: bp and weight read back, no danger |

No build failure, so the three-attempt time-box was never reached.

## Known limits (also in the Space README and `docs/LIVE_LINK.md`)

- Free CPU sleeps when idle; the first load can take up to a minute.
- SQLite lives in `/tmp`, so server-side records reset when the Space restarts.
- Speech recognition is the browser's; Chrome is what was tested, and the direct URL is
  required for the microphone.
- The old `sre-memory-agent` URL no longer works after the rename.

## Not verified by the agent

The microphone on a real phone, behaviour after the Space sleeps, and the visual quality
of the site on a physical device. Those are human checks, recorded in `HUMAN_TASKS.md`.
