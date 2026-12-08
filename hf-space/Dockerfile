# ASHA-Voice — single container for the Hugging Face live demo.
#
# Built from `build/space/` (see scripts/build_space.sh), so the context contains
# `backend/` and `frontend/`. The default `docker compose` setup is untouched:
# this image exists only so the app can run on port 7860 as one process.

# ---------- build the frontend ----------
FROM node:20-slim AS web

WORKDIR /web

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./
# Same-origin calls only; no base URL, no key.
RUN npm run build

# ---------- runtime ----------
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ASHA_STATIC_DIR=/app/static \
    ASHA_DB_PATH=/tmp/asha.db \
    ASHA_REQUIRE_AUTH=1

WORKDIR /app

COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/app ./app
COPY --from=web /web/dist ./static

# Hugging Face runs the container as uid 1000; /tmp is the only writable homes
# both here and on the platform, so SQLite lives there.
RUN useradd --create-home --uid 1000 --shell /usr/sbin/nologin user \
    && chown -R user:user /app

USER user

EXPOSE 7860

# One worker, no reload: a demo does not need either, and both cost memory.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860", "--workers", "1"]
