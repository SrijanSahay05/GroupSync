#!/usr/bin/env bash
# ============================================================================
# FORGE — First-Time SSL Certificate Acquisition
# Usage: ./ssl_init.sh
# Requires: .env.prod with DOMAIN_NAME, CERTBOT_EMAIL set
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
    echo "Error: .env.prod not found. Run setup.sh first."
    exit 1
fi

# Validate required variables
if [ -z "${DOMAIN_NAME:-}" ]; then
    echo "Error: DOMAIN_NAME is not set in .env.prod"
    exit 1
fi

if [ -z "${CERTBOT_EMAIL:-}" ]; then
    echo "Error: CERTBOT_EMAIL is not set in .env.prod"
    exit 1
fi

COMPOSE_FILE="${PROJECT_ROOT}/docker-compose.prod.yml"
COMPOSE_CMD="docker compose -f ${COMPOSE_FILE}"

# Check if cert already exists
CERT_PATH="/etc/letsencrypt/live/${DOMAIN_NAME}"
if ${COMPOSE_CMD} exec certbot test -f "${CERT_PATH}/fullchain.pem" 2>/dev/null; then
    echo "Certificate already exists for ${DOMAIN_NAME}."
    echo "Running renewal check instead..."
    exec "${SCRIPT_DIR}/ssl_renew.sh"
fi

echo "=========================================="
echo " FORGE — SSL Certificate Initialization"
echo "=========================================="
echo ""
echo "Domain:  ${DOMAIN_NAME}"
echo "Email:   ${CERTBOT_EMAIL}"
echo "Staging: ${SSL_STAGING:-false}"
echo ""

# Build domain arguments
DOMAIN_ARGS="-d ${DOMAIN_NAME}"
if [ -n "${DOMAIN_ALIASES:-}" ]; then
    IFS=',' read -ra ALIASES <<< "$DOMAIN_ALIASES"
    for alias in "${ALIASES[@]}"; do
        DOMAIN_ARGS="${DOMAIN_ARGS} -d $(echo "$alias" | xargs)"
    done
fi

# Staging flag
STAGING_FLAG=""
if [ "${SSL_STAGING:-false}" = "true" ]; then
    STAGING_FLAG="--staging"
    echo "⚠  Using Let's Encrypt STAGING environment (for testing)"
fi

# Ensure nginx is running (needed for webroot challenge)
echo "Starting nginx for ACME challenge..."
${COMPOSE_CMD} up -d nginx

# Generate Diffie-Hellman parameters
echo "Generating Diffie-Hellman parameters (this may take a while)..."
${COMPOSE_CMD} exec nginx openssl dhparam -out /etc/nginx/conf.d/dhparam.pem 2048

# Request certificate
echo "Requesting certificate from Let's Encrypt..."
${COMPOSE_CMD} run --rm certbot certonly \
    --webroot \
    --webroot-path=/var/www/certbot \
    --email "${CERTBOT_EMAIL}" \
    --agree-tos \
    --no-eff-email \
    ${STAGING_FLAG} \
    ${DOMAIN_ARGS}

# Reload nginx with SSL
echo "Reloading nginx with SSL configuration..."
${COMPOSE_CMD} exec nginx nginx -s reload

echo ""
echo "✔ SSL certificate obtained successfully!"
echo "  Certificate path: ${CERT_PATH}"
echo ""
echo "Next: Set up auto-renewal cron job:"
echo "  0 3 * * * ${SCRIPT_DIR}/ssl_renew.sh >> /var/log/ssl_renew.log 2>&1"
