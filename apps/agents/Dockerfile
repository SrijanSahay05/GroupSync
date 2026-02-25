# ============================================================================
# FORGE — Agents Dockerfile (Multi-Stage)
# Venv at /opt/venv so it survives /app volume mounts in dev.
# ============================================================================

# ── Base Stage ─────────────────────────────────────────────────────────────
FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update && \
    apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Create virtual environment outside /app so volume mounts don't overwrite it
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# ── Development Stage ──────────────────────────────────────────────────────
FROM base AS development

COPY requirements/base.txt requirements/base.txt
COPY requirements/development.txt requirements/development.txt
RUN pip install --no-cache-dir -r requirements/development.txt

COPY . .

RUN chmod +x entrypoint.sh

EXPOSE 8001

CMD ["/app/entrypoint.sh"]

# ── Production Stage ───────────────────────────────────────────────────────
FROM base AS production

COPY requirements/base.txt requirements/base.txt
RUN pip install --no-cache-dir -r requirements/base.txt

COPY . .

RUN chmod +x entrypoint.sh

RUN addgroup --system appuser && \
    adduser --system --ingroup appuser appuser && \
    chown -R appuser:appuser /app

USER appuser

EXPOSE 8001

CMD ["/app/entrypoint.sh"]
