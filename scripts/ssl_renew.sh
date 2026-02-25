#!/usr/bin/env bash
# ============================================================================
# FORGE — SSL Certificate Renewal
# Usage: ./ssl_renew.sh
# Recommended cron: 0 3 * * * /path/to/ssl_renew.sh >> /var/log/ssl_renew.log 2>&1
# ============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Source environment
if [ -f "${PROJECT_ROOT}/.env.prod" ]; then
    set -a
    source "${PROJECT_ROOT}/.env.prod"
    set +a
else
    echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Error: .env.prod not found."
    exit 1
fi

COMPOSE_FILE="${PROJECT_ROOT}/docker-compose.prod.yml"
COMPOSE_CMD="docker compose -f ${COMPOSE_FILE}"

echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Starting SSL renewal check..."

# Attempt renewal
${COMPOSE_CMD} run --rm certbot renew --webroot --webroot-path=/var/www/certbot --quiet

RENEWAL_EXIT=$?

if [ $RENEWAL_EXIT -eq 0 ]; then
    echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Certificate renewal check completed."
    # Reload nginx to pick up any new certs
    ${COMPOSE_CMD} exec nginx nginx -s reload
    echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Nginx reloaded."
else
    echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Certificate renewal failed with exit code ${RENEWAL_EXIT}."
    exit 1
fi
