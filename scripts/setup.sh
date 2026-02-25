#!/usr/bin/env bash
# ============================================================================
# GROUPSYNC OS — Interactive Setup Wizard
# Full-stack Orchestrated Runtime for Generative Engines
# ============================================================================
set -euo pipefail

# ── Colors & Formatting ────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
BOLD='\033[1m'
DIM='\033[2m'
NC='\033[0m' # No Color

# ── Paths ──────────────────────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# ── Helper Functions ───────────────────────────────────────────────────────
print_banner() {
    echo ""
    echo -e "${MAGENTA}${BOLD}"
    echo "  ╔═══════════════════════════════════════════════════════════╗"
    echo "  ║                                                           ║"
    echo "  ║    ███████╗ ██████╗ ██████╗  ██████╗ ███████╗             ║"
    echo "  ║    ██╔════╝██╔═══██╗██╔══██╗██╔════╝ ██╔════╝             ║"
    echo "  ║    █████╗  ██║   ██║██████╔╝██║  ███╗█████╗               ║"
    echo "  ║    ██╔══╝  ██║   ██║██╔══██╗██║   ██║██╔══╝               ║"
    echo "  ║    ██║     ╚██████╔╝██║  ██║╚██████╔╝███████╗             ║"
    echo "  ║    ╚═╝      ╚═════╝ ╚═╝  ╚═╝ ╚═════╝ ╚══════╝             ║"
    echo "  ║                                                           ║"
    echo "  ║    GroupSync OS your stack. Ship with confidence.                ║"
    echo "  ║                                                           ║"
    echo "  ╚═══════════════════════════════════════════════════════════╝"
    echo -e "${NC}"
    echo ""
}

info() { echo -e "${BLUE}ℹ${NC}  $1"; }
success() { echo -e "${GREEN}✔${NC}  $1"; }
warn() { echo -e "${YELLOW}⚠${NC}  $1"; }
error() { echo -e "${RED}✖${NC}  $1"; }
section() {
    echo ""
    echo -e "${CYAN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${CYAN}${BOLD}  $1${NC}"
    echo -e "${CYAN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo ""
}

prompt() {
    local var_name="$1"
    local prompt_text="$2"
    local default_val="${3:-}"
    local is_secret="${4:-false}"

    if [ -n "$default_val" ]; then
        if [ "$is_secret" = "true" ]; then
            echo -en "${BOLD}  $prompt_text ${DIM}[hidden]${NC}: "
            read -rs value
            echo ""
        else
            echo -en "${BOLD}  $prompt_text ${DIM}[$default_val]${NC}: "
            read -r value
        fi
        value="${value:-$default_val}"
    else
        if [ "$is_secret" = "true" ]; then
            echo -en "${BOLD}  $prompt_text: ${NC}"
            read -rs value
            echo ""
        else
            echo -en "${BOLD}  $prompt_text: ${NC}"
            read -r value
        fi
    fi

    eval "$var_name=\"$value\""
}

prompt_password() {
    local var_name="$1"
    local prompt_text="$2"
    local min_length="${3:-8}"

    while true; do
        echo -en "${BOLD}  $prompt_text ${DIM}(min ${min_length} chars)${NC}: "
        read -rs value
        echo ""
        if [ "${#value}" -ge "$min_length" ]; then
            eval "$var_name=\"$value\""
            break
        else
            warn "Password must be at least ${min_length} characters. Try again."
        fi
    done
}

prompt_choice() {
    local var_name="$1"
    local prompt_text="$2"
    local options="$3"
    local default_val="$4"

    echo -en "${BOLD}  $prompt_text ${DIM}($options) [$default_val]${NC}: "
    read -r value
    value="${value:-$default_val}"
    eval "$var_name=\"$value\""
}

generate_secret_key() {
    python3 -c "import secrets; print(secrets.token_urlsafe(50))" 2>/dev/null \
        || openssl rand -base64 50 | head -c 50 \
        || cat /dev/urandom | LC_ALL=C tr -dc 'a-zA-Z0-9!@#$%^&*(-_=+)' | head -c 50
}

# ── Preflight Checks ──────────────────────────────────────────────────────
preflight_checks() {
    section "Preflight Checks"

    # Detect OS
    local os_name
    case "$(uname -s)" in
        Darwin*)  os_name="macOS" ;;
        Linux*)   os_name="Linux" ;;
        MINGW*|MSYS*|CYGWIN*) os_name="Windows (WSL recommended)" ;;
        *)        os_name="Unknown" ;;
    esac
    info "Detected OS: ${BOLD}${os_name}${NC}"

    # Check Docker
    if command -v docker &> /dev/null; then
        local docker_version
        docker_version=$(docker --version | awk '{print $3}' | tr -d ',')
        success "Docker found: v${docker_version}"
    else
        error "Docker is not installed. Please install Docker first."
        echo -e "  ${DIM}→ https://docs.docker.com/get-docker/${NC}"
        exit 1
    fi

    # Check Docker Compose
    if docker compose version &> /dev/null; then
        local compose_version
        compose_version=$(docker compose version --short 2>/dev/null || echo "unknown")
        success "Docker Compose found: v${compose_version}"
    elif command -v docker-compose &> /dev/null; then
        local compose_version
        compose_version=$(docker-compose --version | awk '{print $4}' | tr -d ',')
        success "Docker Compose (legacy) found: v${compose_version}"
        warn "Consider upgrading to Docker Compose V2 (docker compose)"
    else
        error "Docker Compose is not installed."
        echo -e "  ${DIM}→ https://docs.docker.com/compose/install/${NC}"
        exit 1
    fi

    # Check if Docker daemon is running
    if docker info &> /dev/null 2>&1; then
        success "Docker daemon is running"
    else
        error "Docker daemon is not running. Please start Docker."
        exit 1
    fi

    success "All preflight checks passed!"
}

# ── Section A: Project Identity ────────────────────────────────────────────
collect_project_identity() {
    section "Section A — Project Identity"

    prompt PROJECT_NAME "Project name (slug, no spaces)" "groupsync-os"
    prompt PROJECT_DISPLAY_NAME "Human-readable project name" "GroupSync OS"
    prompt_choice ENVIRONMENT "Target environment" "development/production" "development"
}

# ── Section B: Django / API ────────────────────────────────────────────────
collect_django_config() {
    section "Section B — Django / API"

    local generated_key
    generated_key=$(generate_secret_key)
    DJANGO_SECRET_KEY="$generated_key"
    success "Django secret key auto-generated"

    if [ "$ENVIRONMENT" = "production" ]; then
        DJANGO_DEBUG="False"
    else
        DJANGO_DEBUG="True"
    fi
    info "Debug mode: ${BOLD}${DJANGO_DEBUG}${NC}"

    prompt DJANGO_ALLOWED_HOSTS "Allowed hosts (comma-separated)" "localhost,127.0.0.1"
    prompt DJANGO_CORS_ORIGINS "CORS allowed origins" "http://localhost:80"
    prompt DJANGO_SUPERUSER_EMAIL "Initial superuser email" "admin@example.com"
    prompt_password DJANGO_SUPERUSER_PASSWORD "Initial superuser password" 12
    prompt DJANGO_TIME_ZONE "Django timezone" "UTC"
    prompt API_PORT "Internal API port" "8000"
}

# ── Section C: Database ───────────────────────────────────────────────────
collect_database_config() {
    section "Section C — Database (PostgreSQL + pgvector)"

    prompt POSTGRES_HOST "Postgres host" "db"
    prompt POSTGRES_PORT "Postgres port" "5432"
    prompt POSTGRES_DB "Database name" "${PROJECT_NAME}_db"
    prompt POSTGRES_USER "Database user" "${PROJECT_NAME}_user"
    prompt_password POSTGRES_PASSWORD "Database password" 16
    prompt POSTGRES_SCHEMA "Default schema" "public"
    prompt PGVECTOR_DIMENSION "Vector embedding dimension" "1536"
}

# ── Section D: Redis ──────────────────────────────────────────────────────
collect_redis_config() {
    section "Section D — Redis"

    prompt REDIS_HOST "Redis host" "redis"
    prompt REDIS_PORT "Redis port" "6379"
    prompt_password REDIS_PASSWORD "Redis password" 8
    prompt REDIS_DB_CACHE "Redis DB index for cache" "0"
    prompt REDIS_DB_CELERY "Redis DB index for Celery" "1"
    prompt REDIS_DB_SESSIONS "Redis DB index for sessions" "2"
}

# ── Section E: Celery ─────────────────────────────────────────────────────
collect_celery_config() {
    section "Section E — Celery"

    prompt CELERY_CONCURRENCY "Worker concurrency" "4"
    prompt CELERY_MAX_TASKS_PER_CHILD "Max tasks before worker restart" "1000"
    prompt CELERY_TASK_SOFT_TIME_LIMIT "Soft time limit (seconds)" "300"
    prompt CELERY_TASK_TIME_LIMIT "Hard time limit (seconds)" "360"
}

# ── Section F: AI / Ollama ────────────────────────────────────────────────
collect_ollama_config() {
    section "Section F — AI / Ollama"

    echo -e "  ${DIM}Ollama can run locally (recommended for GPU) or in a container.${NC}"
    echo -e "  ${DIM}  local     → Native GPU access, lower latency (install Ollama on host)${NC}"
    echo -e "  ${DIM}  container → Fully isolated, no native GPU (unless --gpus all on Linux)${NC}"
    echo ""
    prompt_choice OLLAMA_MODE "Ollama mode" "local/container" "local"

    if [ "$OLLAMA_MODE" = "container" ]; then
        OLLAMA_BASE_URL="http://ollama:11434"
    else
        OLLAMA_BASE_URL="http://host.docker.internal:11434"
    fi
    info "Ollama base URL: ${BOLD}${OLLAMA_BASE_URL}${NC}"

    prompt OLLAMA_DEFAULT_MODEL "Default chat model" "llama3.2"
    prompt OLLAMA_EMBEDDING_MODEL "Embedding model" "nomic-embed-text"

    echo ""
    prompt_choice LANGCHAIN_TRACING_V2 "Enable LangSmith tracing?" "true/false" "false"
    if [ "$LANGCHAIN_TRACING_V2" = "true" ]; then
        prompt LANGCHAIN_API_KEY "LangSmith API key" ""
    else
        LANGCHAIN_API_KEY=""
    fi
    prompt LANGCHAIN_PROJECT "LangSmith project name" "${PROJECT_NAME}"
}

# ── Section G: Nginx / Networking ─────────────────────────────────────────
collect_nginx_config() {
    section "Section G — Nginx / Networking"

    prompt NGINX_HTTP_PORT "Public HTTP port" "80"
    prompt NGINX_HTTPS_PORT "Public HTTPS port" "443"
    prompt VITE_DEV_PORT "Vite HMR port (dev only)" "5173"
}

# ── Section H: SSL (Production only) ──────────────────────────────────────
collect_ssl_config() {
    if [ "$ENVIRONMENT" != "production" ]; then
        DOMAIN_NAME=""
        DOMAIN_ALIASES=""
        CERTBOT_EMAIL=""
        SSL_CERT_PATH=""
        SSL_STAGING="false"
        return
    fi

    section "Section H — SSL (Production)"

    prompt DOMAIN_NAME "Primary domain" ""
    while [ -z "$DOMAIN_NAME" ]; do
        warn "Domain name is required for production."
        prompt DOMAIN_NAME "Primary domain" ""
    done
    prompt DOMAIN_ALIASES "Additional domains (comma-separated, optional)" ""
    prompt CERTBOT_EMAIL "Let's Encrypt registration email" ""
    while [ -z "$CERTBOT_EMAIL" ]; do
        warn "Certbot email is required for production SSL."
        prompt CERTBOT_EMAIL "Let's Encrypt registration email" ""
    done
    SSL_CERT_PATH="/etc/letsencrypt/live/${DOMAIN_NAME}"
    info "SSL cert path: ${BOLD}${SSL_CERT_PATH}${NC}"
    prompt_choice SSL_STAGING "Use Let's Encrypt staging (for testing)?" "true/false" "false"
}

# ── Section I: Monitoring & Logging ───────────────────────────────────────
collect_monitoring_config() {
    section "Section I — Monitoring & Logging"

    prompt_choice LOG_LEVEL "Application log level" "DEBUG/INFO/WARNING/ERROR" "INFO"
    prompt SENTRY_DSN "Sentry DSN (optional, press Enter to skip)" ""
    if [ -n "$SENTRY_DSN" ]; then
        prompt SENTRY_ENVIRONMENT "Sentry environment tag" "production"
    else
        SENTRY_ENVIRONMENT="production"
    fi
}

# ── Generate .env Files ───────────────────────────────────────────────────
generate_env_files() {
    section "Generating Environment Files"

    # ── .env.dev ──
    cat > "${PROJECT_ROOT}/.env.dev" << ENVEOF
# ============================================================================
# GROUPSYNC OS — Development Environment
# Generated by setup.sh on $(date -u +"%Y-%m-%dT%H:%M:%SZ")
# ============================================================================

# ── Project ────────────────────────────────────
PROJECT_NAME=${PROJECT_NAME}
PROJECT_DISPLAY_NAME=${PROJECT_DISPLAY_NAME}
DJANGO_ENV=development
DJANGO_SETTINGS_MODULE=config.settings.development
DJANGO_DEBUG=True
DJANGO_SECRET_KEY=${DJANGO_SECRET_KEY}
DJANGO_ALLOWED_HOSTS=${DJANGO_ALLOWED_HOSTS}
DJANGO_CORS_ORIGINS=http://localhost:${NGINX_HTTP_PORT}
DJANGO_TIME_ZONE=${DJANGO_TIME_ZONE}
API_PORT=${API_PORT}

# ── Database ───────────────────────────────────
POSTGRES_HOST=${POSTGRES_HOST}
POSTGRES_PORT=${POSTGRES_PORT}
POSTGRES_DB=${POSTGRES_DB}
POSTGRES_USER=${POSTGRES_USER}
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
POSTGRES_SCHEMA=${POSTGRES_SCHEMA}
PGVECTOR_DIMENSION=${PGVECTOR_DIMENSION}

# ── Redis ──────────────────────────────────────
REDIS_HOST=${REDIS_HOST}
REDIS_PORT=${REDIS_PORT}
REDIS_PASSWORD=${REDIS_PASSWORD}
REDIS_DB_CACHE=${REDIS_DB_CACHE}
REDIS_DB_CELERY=${REDIS_DB_CELERY}
REDIS_DB_SESSIONS=${REDIS_DB_SESSIONS}

# ── Celery ─────────────────────────────────────
CELERY_CONCURRENCY=${CELERY_CONCURRENCY}
CELERY_MAX_TASKS_PER_CHILD=${CELERY_MAX_TASKS_PER_CHILD}
CELERY_TASK_SOFT_TIME_LIMIT=${CELERY_TASK_SOFT_TIME_LIMIT}
CELERY_TASK_TIME_LIMIT=${CELERY_TASK_TIME_LIMIT}

# ── Ollama / AI ────────────────────────────────
OLLAMA_MODE=${OLLAMA_MODE}
OLLAMA_BASE_URL=${OLLAMA_BASE_URL}
OLLAMA_DEFAULT_MODEL=${OLLAMA_DEFAULT_MODEL}
OLLAMA_EMBEDDING_MODEL=${OLLAMA_EMBEDDING_MODEL}
LANGCHAIN_TRACING_V2=${LANGCHAIN_TRACING_V2}
LANGCHAIN_API_KEY=${LANGCHAIN_API_KEY}
LANGCHAIN_PROJECT=${LANGCHAIN_PROJECT}

# ── Nginx ──────────────────────────────────────
NGINX_HTTP_PORT=${NGINX_HTTP_PORT}
VITE_DEV_PORT=${VITE_DEV_PORT}

# ── Superuser ──────────────────────────────────
DJANGO_SUPERUSER_EMAIL=${DJANGO_SUPERUSER_EMAIL}
DJANGO_SUPERUSER_PASSWORD=${DJANGO_SUPERUSER_PASSWORD}

# ── Logging ────────────────────────────────────
LOG_LEVEL=${LOG_LEVEL}
ENVEOF
    success "Generated .env.dev"

    # ── .env.prod ──
    cat > "${PROJECT_ROOT}/.env.prod" << ENVEOF
# ============================================================================
# GROUPSYNC OS — Production Environment
# Generated by setup.sh on $(date -u +"%Y-%m-%dT%H:%M:%SZ")
# ============================================================================

# ── Project ────────────────────────────────────
PROJECT_NAME=${PROJECT_NAME}
PROJECT_DISPLAY_NAME=${PROJECT_DISPLAY_NAME}
DJANGO_ENV=production
DJANGO_SETTINGS_MODULE=config.settings.production
DJANGO_DEBUG=False
DJANGO_SECRET_KEY=${DJANGO_SECRET_KEY}
DJANGO_ALLOWED_HOSTS=${DOMAIN_NAME:-${DJANGO_ALLOWED_HOSTS}}
DJANGO_CORS_ORIGINS=https://${DOMAIN_NAME:-localhost}
DJANGO_TIME_ZONE=${DJANGO_TIME_ZONE}
API_PORT=${API_PORT}

# ── Database ───────────────────────────────────
POSTGRES_HOST=${POSTGRES_HOST}
POSTGRES_PORT=${POSTGRES_PORT}
POSTGRES_DB=${POSTGRES_DB}
POSTGRES_USER=${POSTGRES_USER}
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
POSTGRES_SCHEMA=${POSTGRES_SCHEMA}
PGVECTOR_DIMENSION=${PGVECTOR_DIMENSION}

# ── Redis ──────────────────────────────────────
REDIS_HOST=${REDIS_HOST}
REDIS_PORT=${REDIS_PORT}
REDIS_PASSWORD=${REDIS_PASSWORD}
REDIS_DB_CACHE=${REDIS_DB_CACHE}
REDIS_DB_CELERY=${REDIS_DB_CELERY}
REDIS_DB_SESSIONS=${REDIS_DB_SESSIONS}

# ── Celery ─────────────────────────────────────
CELERY_CONCURRENCY=${CELERY_CONCURRENCY}
CELERY_MAX_TASKS_PER_CHILD=${CELERY_MAX_TASKS_PER_CHILD}
CELERY_TASK_SOFT_TIME_LIMIT=${CELERY_TASK_SOFT_TIME_LIMIT}
CELERY_TASK_TIME_LIMIT=${CELERY_TASK_TIME_LIMIT}

# ── Ollama / AI ────────────────────────────────
OLLAMA_MODE=${OLLAMA_MODE}
OLLAMA_BASE_URL=${OLLAMA_BASE_URL}
OLLAMA_DEFAULT_MODEL=${OLLAMA_DEFAULT_MODEL}
OLLAMA_EMBEDDING_MODEL=${OLLAMA_EMBEDDING_MODEL}
LANGCHAIN_TRACING_V2=${LANGCHAIN_TRACING_V2}
LANGCHAIN_API_KEY=${LANGCHAIN_API_KEY}
LANGCHAIN_PROJECT=${LANGCHAIN_PROJECT}

# ── Nginx ──────────────────────────────────────
NGINX_HTTP_PORT=${NGINX_HTTP_PORT}
NGINX_HTTPS_PORT=${NGINX_HTTPS_PORT}

# ── SSL ────────────────────────────────────────
DOMAIN_NAME=${DOMAIN_NAME}
DOMAIN_ALIASES=${DOMAIN_ALIASES}
CERTBOT_EMAIL=${CERTBOT_EMAIL}
SSL_CERT_PATH=${SSL_CERT_PATH}
SSL_STAGING=${SSL_STAGING}

# ── Superuser ──────────────────────────────────
DJANGO_SUPERUSER_EMAIL=${DJANGO_SUPERUSER_EMAIL}
DJANGO_SUPERUSER_PASSWORD=${DJANGO_SUPERUSER_PASSWORD}

# ── Logging / Monitoring ──────────────────────
LOG_LEVEL=${LOG_LEVEL}
SENTRY_DSN=${SENTRY_DSN}
SENTRY_ENVIRONMENT=${SENTRY_ENVIRONMENT}
ENVEOF
    success "Generated .env.prod"

    # Create .env symlink so Docker Compose auto-loads the right file
    # (Docker Compose reads .env by default for variable substitution in YAML)
    local env_target=".env.dev"
    if [ "$ENVIRONMENT" = "production" ]; then
        env_target=".env.prod"
    fi
    ln -sf "$env_target" "${PROJECT_ROOT}/.env"
    success "Created .env → $env_target symlink"
}

# ── Generate Docker Compose Files ─────────────────────────────────────────
generate_docker_compose() {
    section "Generating Docker Compose Files"

    # ── docker-compose.dev.yml ──
    local ollama_dev_service=""
    if [ "$OLLAMA_MODE" = "container" ]; then
        ollama_dev_service="
  ollama:
    image: ollama/ollama:latest
    container_name: \${PROJECT_NAME}_ollama
    volumes:
      - ollama_data:/root/.ollama
    ports:
      - \"11434:11434\"
    restart: unless-stopped"
    fi

    local ollama_dev_volume=""
    if [ "$OLLAMA_MODE" = "container" ]; then
        ollama_dev_volume="
  ollama_data:"
    fi

    local agents_depends_ollama=""
    if [ "$OLLAMA_MODE" = "container" ]; then
        agents_depends_ollama="
      - ollama"
    fi

    cat > "${PROJECT_ROOT}/docker-compose.dev.yml" << COMPOSEEOF
# ============================================================================
# GROUPSYNC OS — Development Docker Compose
# Generated by setup.sh
# ============================================================================

services:
  # ── Database ─────────────────────────────────
  db:
    image: pgvector/pgvector:pg16
    container_name: \${PROJECT_NAME}_db
    env_file:
      - .env.dev
    environment:
      POSTGRES_DB: \${POSTGRES_DB}
      POSTGRES_USER: \${POSTGRES_USER}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "\${POSTGRES_PORT}:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER} -d \${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  # ── Redis ────────────────────────────────────
  redis:
    image: redis:7-alpine
    container_name: \${PROJECT_NAME}_redis
    env_file:
      - .env.dev
    command: redis-server --requirepass \${REDIS_PASSWORD}
    ports:
      - "\${REDIS_PORT}:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "\${REDIS_PASSWORD}", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  # ── Django API ───────────────────────────────
  api:
    build:
      context: ./apps/api
      dockerfile: Dockerfile
      target: development
    container_name: \${PROJECT_NAME}_api
    command: /app/entrypoint.sh
    volumes:
      - ./apps/api:/app
      - ./scripts:/app/scripts
      - static_files:/app/staticfiles
    ports:
      - "\${API_PORT}:8000"
    env_file:
      - .env.dev
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped

  # ── Celery Worker ────────────────────────────
  celery:
    build:
      context: ./apps/api
      dockerfile: Dockerfile
      target: development
    container_name: \${PROJECT_NAME}_celery
    command: /opt/venv/bin/celery -A config worker --loglevel=\${LOG_LEVEL} --concurrency=\${CELERY_CONCURRENCY}
    volumes:
      - ./apps/api:/app
    env_file:
      - .env.dev
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped

  # ── Celery Beat ──────────────────────────────
  celery-beat:
    build:
      context: ./apps/api
      dockerfile: Dockerfile
      target: development
    container_name: \${PROJECT_NAME}_celery_beat
    command: /opt/venv/bin/celery -A config beat --loglevel=\${LOG_LEVEL} --scheduler django_celery_beat.schedulers:DatabaseScheduler
    volumes:
      - ./apps/api:/app
    env_file:
      - .env.dev
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped

  # ── Agents Service ──────────────────────────
  agents:
    build:
      context: ./apps/agents
      dockerfile: Dockerfile
      target: development
    container_name: \${PROJECT_NAME}_agents
    command: /app/entrypoint.sh
    volumes:
      - ./apps/agents:/app
      - ./scripts:/app/scripts
    ports:
      - "8001:8001"
    env_file:
      - .env.dev
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy${agents_depends_ollama}
    restart: unless-stopped

  # ── Frontend (Vite HMR) ─────────────────────
  frontend:
    build:
      context: ./apps/frontend
      dockerfile: Dockerfile
      target: development
    container_name: \${PROJECT_NAME}_frontend
    command: /app/entrypoint.sh
    volumes:
      - ./apps/frontend:/app
      - /app/node_modules
    ports:
      - "\${VITE_DEV_PORT}:5173"
    env_file:
      - .env.dev
    restart: unless-stopped

  # ── Nginx Reverse Proxy ─────────────────────
  nginx:
    build:
      context: ./nginx
      dockerfile: Dockerfile
    container_name: \${PROJECT_NAME}_nginx
    env_file:
      - .env.dev
    ports:
      - "\${NGINX_HTTP_PORT}:80"
    volumes:
      - ./nginx/nginx.dev.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - static_files:/app/staticfiles:ro
    depends_on:
      - api
      - frontend
    restart: unless-stopped
${ollama_dev_service}

volumes:
  postgres_data:
  redis_data:
  static_files:${ollama_dev_volume}

networks:
  default:
    name: \${PROJECT_NAME}_network
COMPOSEEOF
    success "Generated docker-compose.dev.yml"

    # ── docker-compose.prod.yml ──
    local ollama_prod_service=""
    if [ "$OLLAMA_MODE" = "container" ]; then
        ollama_prod_service="
  ollama:
    image: ollama/ollama:latest
    container_name: \${PROJECT_NAME}_ollama
    volumes:
      - ollama_data:/root/.ollama
    restart: unless-stopped
    deploy:
      resources:
        limits:
          memory: 8G"
    fi

    local ollama_prod_volume=""
    if [ "$OLLAMA_MODE" = "container" ]; then
        ollama_prod_volume="
  ollama_data:"
    fi

    cat > "${PROJECT_ROOT}/docker-compose.prod.yml" << COMPOSEEOF
# ============================================================================
# GROUPSYNC OS — Production Docker Compose
# Generated by setup.sh
# ============================================================================

services:
  # ── Database ─────────────────────────────────
  db:
    image: pgvector/pgvector:pg16
    container_name: \${PROJECT_NAME}_db
    env_file:
      - .env.prod
    environment:
      POSTGRES_DB: \${POSTGRES_DB}
      POSTGRES_USER: \${POSTGRES_USER}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./backups:/backups
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER} -d \${POSTGRES_DB}"]
      interval: 30s
      timeout: 10s
      retries: 5
    restart: always

  # ── Redis ────────────────────────────────────
  redis:
    image: redis:7-alpine
    container_name: \${PROJECT_NAME}_redis
    env_file:
      - .env.prod
    command: redis-server --requirepass \${REDIS_PASSWORD} --appendonly yes
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "\${REDIS_PASSWORD}", "ping"]
      interval: 30s
      timeout: 10s
      retries: 5
    restart: always

  # ── Django API (Gunicorn) ────────────────────
  api:
    build:
      context: ./apps/api
      dockerfile: Dockerfile
      target: production
    container_name: \${PROJECT_NAME}_api
    command: /app/entrypoint.sh
    volumes:
      - static_files:/app/staticfiles
      - media_files:/app/media
    env_file:
      - .env.prod
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: always
    deploy:
      resources:
        limits:
          memory: 2G

  # ── Celery Worker ────────────────────────────
  celery:
    build:
      context: ./apps/api
      dockerfile: Dockerfile
      target: production
    container_name: \${PROJECT_NAME}_celery
    command: /opt/venv/bin/celery -A config worker --loglevel=\${LOG_LEVEL} --concurrency=\${CELERY_CONCURRENCY} --max-tasks-per-child=\${CELERY_MAX_TASKS_PER_CHILD}
    env_file:
      - .env.prod
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: always
    deploy:
      resources:
        limits:
          memory: 2G

  # ── Celery Beat ──────────────────────────────
  celery-beat:
    build:
      context: ./apps/api
      dockerfile: Dockerfile
      target: production
    container_name: \${PROJECT_NAME}_celery_beat
    command: /opt/venv/bin/celery -A config beat --loglevel=\${LOG_LEVEL} --scheduler django_celery_beat.schedulers:DatabaseScheduler
    env_file:
      - .env.prod
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: always

  # ── Agents Service ──────────────────────────
  agents:
    build:
      context: ./apps/agents
      dockerfile: Dockerfile
      target: production
    container_name: \${PROJECT_NAME}_agents
    command: /app/entrypoint.sh
    env_file:
      - .env.prod
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: always
    deploy:
      resources:
        limits:
          memory: 4G
${ollama_prod_service}

  # ── Nginx Reverse Proxy + SSL ────────────────
  nginx:
    build:
      context: ./nginx
      dockerfile: Dockerfile
    container_name: \${PROJECT_NAME}_nginx
    env_file:
      - .env.prod
    ports:
      - "\${NGINX_HTTP_PORT}:80"
      - "\${NGINX_HTTPS_PORT}:443"
    volumes:
      - ./nginx/nginx.prod.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - static_files:/app/staticfiles:ro
      - media_files:/app/media:ro
      - certbot_www:/var/www/certbot:ro
      - certbot_conf:/etc/letsencrypt:ro
    depends_on:
      - api
    restart: always

  # ── Certbot (SSL) ───────────────────────────
  certbot:
    image: certbot/certbot:latest
    container_name: \${PROJECT_NAME}_certbot
    volumes:
      - certbot_www:/var/www/certbot
      - certbot_conf:/etc/letsencrypt
    entrypoint: "/bin/sh -c 'trap exit TERM; while :; do certbot renew; sleep 12h & wait \$\${!}; done;'"
    restart: always

volumes:
  postgres_data:
  redis_data:
  static_files:
  media_files:
  certbot_www:
  certbot_conf:${ollama_prod_volume}

networks:
  default:
    name: \${PROJECT_NAME}_network
COMPOSEEOF
    success "Generated docker-compose.prod.yml"
}

# ── Post-Setup Actions ────────────────────────────────────────────────────
post_setup() {
    section "Post-Setup"

    prompt_choice PULL_IMAGES "Pull Docker images now?" "yes/no" "no"
    if [ "$PULL_IMAGES" = "yes" ]; then
        info "Pulling Docker images..."
        if [ "$ENVIRONMENT" = "production" ]; then
            docker compose -f "${PROJECT_ROOT}/docker-compose.prod.yml" pull 2>/dev/null \
                || docker-compose -f "${PROJECT_ROOT}/docker-compose.prod.yml" pull
        else
            docker compose -f "${PROJECT_ROOT}/docker-compose.dev.yml" pull 2>/dev/null \
                || docker-compose -f "${PROJECT_ROOT}/docker-compose.dev.yml" pull
        fi
        success "Docker images pulled"
    fi
}

# ── Print Summary ─────────────────────────────────────────────────────────
print_summary() {
    section "Setup Complete! 🚀"

    echo -e "${GREEN}${BOLD}  Files generated:${NC}"
    echo -e "    ${DIM}├── .env.dev${NC}"
    echo -e "    ${DIM}├── .env.prod${NC}"
    echo -e "    ${DIM}├── docker-compose.dev.yml${NC}"
    echo -e "    ${DIM}└── docker-compose.prod.yml${NC}"
    echo ""
    echo -e "${CYAN}${BOLD}  Next Steps:${NC}"
    echo ""
    echo -e "  ${BOLD}1.${NC} Boot development environment:"
    echo -e "     ${DIM}\$ docker compose -f docker-compose.dev.yml up --build${NC}"
    echo ""
    echo -e "  ${BOLD}2.${NC} Access your services:"
    echo -e "     ${DIM}Frontend (Vite HMR):  http://localhost:${NGINX_HTTP_PORT}${NC}"
    echo -e "     ${DIM}Django Admin:         http://localhost:${NGINX_HTTP_PORT}/admin/${NC}"
    echo -e "     ${DIM}API:                  http://localhost:${NGINX_HTTP_PORT}/api/${NC}"
    echo -e "     ${DIM}API Docs (Swagger):   http://localhost:${NGINX_HTTP_PORT}/api/docs/${NC}"
    echo -e "     ${DIM}API Docs (ReDoc):     http://localhost:${NGINX_HTTP_PORT}/api/redoc/${NC}"
    echo ""

    if [ "$ENVIRONMENT" = "production" ]; then
        echo -e "  ${BOLD}3.${NC} Initialize SSL (first deployment):"
        echo -e "     ${DIM}\$ ./scripts/ssl_init.sh${NC}"
        echo ""
        echo -e "  ${BOLD}4.${NC} Boot production environment:"
        echo -e "     ${DIM}\$ docker compose -f docker-compose.prod.yml up -d --build${NC}"
        echo ""
        echo -e "  ${BOLD}5.${NC} Set up SSL auto-renewal (add to crontab):"
        echo -e "     ${DIM}0 3 * * * $(realpath "${SCRIPT_DIR}/ssl_renew.sh") >> /var/log/ssl_renew.log 2>&1${NC}"
    fi

    echo ""
    echo -e "${MAGENTA}${BOLD}  Forge your stack. Ship with confidence. ⚒️${NC}"
    echo ""
}

# ── Main ──────────────────────────────────────────────────────────────────
main() {
    print_banner
    preflight_checks

    collect_project_identity
    collect_django_config
    collect_database_config
    collect_redis_config
    collect_celery_config
    collect_ollama_config
    collect_nginx_config
    collect_ssl_config
    collect_monitoring_config

    generate_env_files
    generate_docker_compose
    post_setup
    print_summary
}

main "$@"
