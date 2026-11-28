# 08. Docker and infrastructure

## 1. Goal
`docker compose up --build` on a clean machine starts the app; `http://localhost:8080` shows the main screen. Two services: `api` (FastAPI) and `web` (nginx serving the React build and proxying `/api/` to `api`). No env vars, no keys, no model downloads, no external network required at runtime.

## 2. Files (reference versions are in `reference/`; adapt, do not blindly copy)
- `docker-compose.yml`: services `api`, `web`; named volume `asha_data` mounted at `/data` in `api`; `web` depends on `api` being healthy; healthcheck for `api` using Python (the slim image has no curl).
- `backend/Dockerfile`: `python:3.11-slim`, install pinned requirements, copy `app`, `eval`, `tests`; non-root user; `/data` owned by that user; `ASHA_DB_PATH=/data/asha.db`; run uvicorn on 8000.
- `frontend/Dockerfile`: multi-stage: `node:20-alpine` build (requires committed `package-lock.json`, use `npm ci`), then `nginx:1.27-alpine` serving `dist`.
- `frontend/nginx.conf`: serve static files, SPA fallback to `index.html`, `location /api/` proxy to `http://api:8000`, no-cache for `sw.js`.
- `.dockerignore` (root of each build context): `node_modules`, `dist`, `.git`, `__pycache__`, `.pytest_cache`, `.venv`, `*.log`.

## 3. Commands (all must be documented in the README and work exactly as written)
```
docker compose up --build            # start
docker compose down -v               # stop and remove volume
docker compose run --rm api pytest   # backend tests (tests copied into the image)
docker compose run --rm api python -m eval.run   # evaluation (seeded)
cd frontend && npm ci && npm test    # frontend tests (host)
bash scripts/clean_start_test.sh     # clean-machine check
```

## 4. Pitfalls to avoid
- Missing `package-lock.json` breaks `npm ci`; commit it.
- `depends_on` with `service_healthy` needs a healthcheck that works inside the image.
- nginx resolves `api` at startup; keep `depends_on` healthy.
- `proxy_pass http://api:8000;` without a trailing slash keeps the `/api/` prefix in the request, which matches the backend routes.
- Do not bake secrets or `.env` into images. `.env.example` just says no variables are needed.
- Do not mount host paths required to start.
- Keep image builds free of network calls other than package installs from public registries.
- Speech APIs need a secure context; `http://localhost` qualifies, other hostnames need HTTPS (relevant only for a live link).

## 5. Clean-start test (`scripts/clean_start_test.sh`)
Starts from `docker compose down -v`, builds and starts, waits for health through nginx, fetches the home page (must contain "ASHA-Voice"), posts the three sample transcripts to `/api/extract` and checks valid JSON, then brings everything down and prints `CLEAN_START_OK`. See `reference/clean_start_test.sh`. The final report must paste its real output.

## 6. Live link (optional, last)
A static build plus the API on a free host. Speech APIs need HTTPS. Never block the submission for this. Remove nothing from the one-command start to support it.
