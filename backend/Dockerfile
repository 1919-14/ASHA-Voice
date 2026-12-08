FROM python:3.11-slim

# No bytecode in the image, and logs appear immediately.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ASHA_DB_PATH=/data/asha.db \
    ASHA_REQUIRE_AUTH=1

WORKDIR /srv

# Dependencies first so the layer is cached across application-only changes.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

# The evaluation harness, so `docker compose run --rm api python -m eval.run` works.
COPY eval ./eval

# Run as a non-root user; /data is the mounted volume for SQLite.
RUN useradd --create-home --shell /usr/sbin/nologin appuser \
    && mkdir -p /data \
    && chown -R appuser:appuser /data
USER appuser

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
