#!/bin/bash
# ============================================================================
# FORGE — Agents Service Entrypoint
# ============================================================================
set -e

# Activate virtual environment
source /opt/venv/bin/activate

echo "🤖 FORGE Agents — Starting up..."

# 1. Wait for Postgres
echo "⏳ Waiting for PostgreSQL..."
/app/scripts/wait_for_it.sh ${POSTGRES_HOST}:${POSTGRES_PORT} -t 60

# 2. Wait for Redis
echo "⏳ Waiting for Redis..."
/app/scripts/wait_for_it.sh ${REDIS_HOST}:${REDIS_PORT} -t 30

# 3. Pull models if using containerized Ollama
if [ "$OLLAMA_MODE" = "container" ]; then
    echo "⏳ Waiting for Ollama..."
    /app/scripts/wait_for_it.sh ollama:11434 -t 120

    echo "📥 Pulling default model: ${OLLAMA_DEFAULT_MODEL}..."
    curl -s -X POST http://ollama:11434/api/pull -d "{\"name\": \"${OLLAMA_DEFAULT_MODEL}\"}" || true

    echo "📥 Pulling embedding model: ${OLLAMA_EMBEDDING_MODEL}..."
    curl -s -X POST http://ollama:11434/api/pull -d "{\"name\": \"${OLLAMA_EMBEDDING_MODEL}\"}" || true
fi

# 4. Start server
if [ "$DJANGO_ENV" = "production" ]; then
    echo "🚀 Starting Uvicorn (production)..."
    exec uvicorn main:app --host 0.0.0.0 --port 8001 --workers 2
else
    echo "🚀 Starting Uvicorn (development with reload)..."
    exec uvicorn main:app --host 0.0.0.0 --port 8001 --reload
fi
