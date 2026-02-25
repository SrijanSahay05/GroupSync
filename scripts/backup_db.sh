#!/usr/bin/env bash
# ============================================================================
# FORGE — PostgreSQL Database Backup
# Usage: ./backup_db.sh [dev|prod]
# ============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

ENV="${1:-dev}"
ENV_FILE="${PROJECT_ROOT}/.env.${ENV}"
COMPOSE_FILE="${PROJECT_ROOT}/docker-compose.${ENV}.yml"
BACKUP_DIR="${PROJECT_ROOT}/backups"

# Source environment
if [ -f "$ENV_FILE" ]; then
    set -a
    source "$ENV_FILE"
    set +a
else
    echo "Error: ${ENV_FILE} not found. Run setup.sh first."
    exit 1
fi

# Create backup directory
mkdir -p "$BACKUP_DIR"

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/${POSTGRES_DB}_${TIMESTAMP}.sql.gz"

echo "=========================================="
echo " FORGE — Database Backup"
echo "=========================================="
echo ""
echo "Database: ${POSTGRES_DB}"
echo "Target:   ${BACKUP_FILE}"
echo ""

COMPOSE_CMD="docker compose -f ${COMPOSE_FILE}"

# Perform backup
${COMPOSE_CMD} exec -T db pg_dump \
    -U "${POSTGRES_USER}" \
    -d "${POSTGRES_DB}" \
    --no-owner \
    --no-acl \
    | gzip > "$BACKUP_FILE"

# Verify backup
if [ -f "$BACKUP_FILE" ] && [ -s "$BACKUP_FILE" ]; then
    BACKUP_SIZE=$(du -h "$BACKUP_FILE" | awk '{print $1}')
    echo "✔ Backup completed: ${BACKUP_FILE} (${BACKUP_SIZE})"
else
    echo "✖ Backup failed or file is empty."
    exit 1
fi

# Cleanup old backups (keep last 7)
echo "Cleaning up old backups (keeping last 7)..."
ls -tp "${BACKUP_DIR}/${POSTGRES_DB}_"*.sql.gz 2>/dev/null | tail -n +8 | xargs -r rm --
echo "Done."
