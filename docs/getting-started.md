# Getting Started

## Prerequisites

| Tool | Minimum version | Notes |
|------|----------------|-------|
| Docker | 24.x | Docker Desktop on macOS / Windows; Docker Engine on Linux |
| Docker Compose | v2 (plugin) | `docker compose` (no dash). Legacy `docker-compose` also works. |
| Git | Any | |
| Ollama | Latest | Only required if running Ollama locally (recommended for GPU access). Install from https://ollama.com |

Everything else — Python, Node, PostgreSQL, Redis — runs inside Docker. You do **not** need them installed on your host machine.

---

## 1. Clone the Repository

```bash
git clone <your-repo-url> my-project
cd my-project
```

---

## 2. Run the Setup Wizard

The setup wizard is the single source of truth for environment configuration. It generates `.env.dev`, `.env.prod`, `docker-compose.dev.yml`, and `docker-compose.prod.yml`.

```bash
chmod +x scripts/setup.sh
./scripts/setup.sh
```

The wizard walks through nine sections:

| Section | What it configures |
|---------|--------------------|
| A — Project identity | Project slug, display name, target environment |
| B — Django / API | Secret key (auto-generated), allowed hosts, CORS, superuser, timezone |
| C — Database | PostgreSQL credentials, schema, pgvector dimension |
| D — Redis | Password, DB indices for cache / Celery / sessions |
| E — Celery | Worker concurrency, task time limits |
| F — AI / Ollama | Local vs container mode, default chat model, embedding model, LangSmith |
| G — Nginx | HTTP/HTTPS ports, Vite dev port |
| H — SSL | Domain, Certbot email (production only) |
| I — Monitoring | Log level, Sentry DSN |

> For development, accept most defaults. The only values you should change are project name, superuser credentials, and database password.

After the wizard completes, a `.env` symlink pointing to `.env.dev` (or `.env.prod`) is created automatically. Docker Compose reads `.env` by default for variable substitution.

---

## 3. Pull an Ollama Model (Local Mode)

If you chose `local` Ollama mode (default), make sure Ollama is running on your host and pull the models you need:

```bash
ollama pull llama3.2
ollama pull nomic-embed-text
```

You can verify they are available:

```bash
ollama list
```

---

## 4. Start the Development Environment

```bash
docker compose -f docker-compose.dev.yml up --build
```

First boot takes a few minutes — Docker downloads base images and builds each service layer. Subsequent starts are fast.

On startup, the Django entrypoint automatically:
1. Waits for PostgreSQL to be ready
2. Runs `migrate`
3. Creates the superuser (if `DJANGO_SUPERUSER_EMAIL` / `DJANGO_SUPERUSER_PASSWORD` are set)
4. Runs `collectstatic`
5. Starts the development server (`runserver 0.0.0.0:8000`)

The FastAPI entrypoint starts Uvicorn with `--reload` in development.

The frontend entrypoint runs `npm install` (if `node_modules` is absent) then `vite dev`.

---

## 5. Access Services

| Service | URL |
|---------|-----|
| Frontend | http://localhost |
| Django Admin | http://localhost/admin/ |
| REST API | http://localhost/api/ |
| Swagger UI | http://localhost/api/docs/ |
| ReDoc | http://localhost/api/redoc/ |
| OpenAPI schema | http://localhost/api/schema/ |
| Health check | http://localhost/api/health/ |
| FastAPI docs | http://localhost/api/agents/docs |

> All requests go through Nginx on port 80. You never need to hit `8000` or `8001` directly during development.

---

## 6. Running Tests

### Django

```bash
# All tests
docker compose -f docker-compose.dev.yml exec api python manage.py test

# Single app
docker compose -f docker-compose.dev.yml exec api python manage.py test accounts
docker compose -f docker-compose.dev.yml exec api python manage.py test health
```

### Frontend

```bash
docker compose -f docker-compose.dev.yml exec frontend npm run test    # Vitest
docker compose -f docker-compose.dev.yml exec frontend npm run lint    # ESLint (zero warnings)
docker compose -f docker-compose.dev.yml exec frontend npm run build   # TypeScript + Vite build
```

---

## 7. Common Management Commands

### Database

```bash
# Apply migrations
docker compose -f docker-compose.dev.yml exec api python manage.py migrate

# Create migrations after model changes
docker compose -f docker-compose.dev.yml exec api python manage.py makemigrations

# Open a Django shell
docker compose -f docker-compose.dev.yml exec api python manage.py shell

# Open a psql shell
docker compose -f docker-compose.dev.yml exec db psql -U $POSTGRES_USER -d $POSTGRES_DB
```

### Static Files

```bash
docker compose -f docker-compose.dev.yml exec api python manage.py collectstatic --noinput
```

### Create a Superuser Manually

```bash
docker compose -f docker-compose.dev.yml exec api python manage.py createsuperuser
```

### Celery

```bash
# Check active workers
docker compose -f docker-compose.dev.yml exec celery celery -A config inspect active

# Purge all queued tasks (destructive — use with care)
docker compose -f docker-compose.dev.yml exec celery celery -A config purge
```

### View Logs

```bash
docker compose -f docker-compose.dev.yml logs -f api
docker compose -f docker-compose.dev.yml logs -f agents
docker compose -f docker-compose.dev.yml logs -f celery
docker compose -f docker-compose.dev.yml logs -f nginx
```

---

## 8. Stopping and Cleaning Up

```bash
# Stop all containers (preserves volumes)
docker compose -f docker-compose.dev.yml down

# Stop and remove volumes (destroys database data)
docker compose -f docker-compose.dev.yml down -v

# Remove all built images for a clean rebuild
docker compose -f docker-compose.dev.yml down --rmi local
```

---

## 9. Environment Files

| File | Purpose | Committed? |
|------|---------|-----------|
| `.env.example` | Template showing all available variables | Yes |
| `.env.dev` | Development secrets (generated by setup.sh) | No |
| `.env.prod` | Production secrets (generated by setup.sh) | No |
| `.env` | Symlink → `.env.dev` or `.env.prod` | No |
| `docker-compose.dev.yml` | Development compose (generated by setup.sh) | No |
| `docker-compose.prod.yml` | Production compose (generated by setup.sh) | No |

Re-run `./scripts/setup.sh` at any time to regenerate environment and compose files. The wizard will overwrite the existing files.
