# PHASE 0: Repo and infrastructure scaffold (about 1.5 h)

**Goal:** a repo that starts with one command and shows a skeleton main screen, with the docs and contract in place.
**Inputs:** `06_API_CONTRACT.md`, `08_DOCKER_AND_INFRA.md`, `reference/` files.

## Tasks
- [ ] T0.1 Create folders per `04_ARCHITECTURE.md` section 7; copy this context folder to `docs/context/`; copy `06_API_CONTRACT.md` to `docs/CONTRACT.md`; write `docs/ARCHITECTURE.md` (layers summary).
- [ ] T0.2 Backend: FastAPI app, `GET /api/health`, config, pinned `requirements.txt`, Dockerfile, one pytest.
- [ ] T0.3 Frontend: Vite React TS (strict). Main screen shows "ASHA-Voice", banner "Demo only. Not medical advice.", a disabled mic button "Bolo / Speak", and a status chip from `/api/health`. `index.html` title contains "ASHA-Voice". One vitest. Commit `package-lock.json`.
- [ ] T0.3b Add `frontend/src/styles/tokens.css` from `17_DESIGN.md` and self-hosted fonts via `@fontsource` (bundled at build; no runtime CDN).
- [ ] T0.4 `docker-compose.yml`, both Dockerfiles, `nginx.conf`, `.dockerignore`, `.gitignore`, `.env.example`, LICENSE (MIT) adapted from `reference/`.
- [ ] T0.5 `scripts/clean_start_test.sh` from `reference/`.
- [ ] T0.6 README skeleton: what it is, one-command start, tests, folder map.
- [ ] T0.7 Create `docs/DECISIONS.md`, `docs/QUESTIONS.md`, `docs/HUMAN_TASKS.md`, `docs/TASKS.md` (copy of the master list).

## Acceptance
- [ ] A0.1 Fresh clone: `docker compose up --build` succeeds; `http://localhost:8080` shows the screen and "Server connected".
- [ ] A0.2 `curl http://localhost:8080/api/health` returns `{"status":"ok","version":"0.1.0"}`.
- [ ] A0.3 `pytest` and `npm test` pass; no secrets in the repo.
## Evidence for the report
Paste real outputs of compose up, curl health and both test runs.
