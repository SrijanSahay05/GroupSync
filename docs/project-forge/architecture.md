# Architecture Reference

## Overview

GROUPSYNC OS is a three-service monorepo orchestrated via Docker Compose and routed through a single Nginx reverse proxy. Each service is independently buildable and deployable; they share a PostgreSQL database and a Redis instance but otherwise communicate only through defined HTTP contracts.

```
┌──────────────────────────────────────────────────────────────┐
│                        Client Browser                        │
└───────────────────────────┬──────────────────────────────────┘
                            │ :80 / :443
┌───────────────────────────▼──────────────────────────────────┐
│                    Nginx (Reverse Proxy)                      │
│                                                              │
│  /*              → Frontend (Vite :5173 dev | dist/ prod)    │
│  /api/*          → Django API (:8000)                        │
│  /api/agents/*   → FastAPI Agents (:8001)                    │
│  /static/*       → WhiteNoise / Nginx static files           │
└────────┬──────────────────┬──────────────────────────────────┘
         │                  │
┌────────▼──────┐  ┌────────▼──────────────────────────────────┐
│  React/Vite   │  │              Django API                    │
│  (Frontend)   │  │                                           │
│               │  │  ┌─────────────────────────────────────┐  │
│  Zustand      │  │  │ accounts │ core │ health            │  │
│  TanStack Q   │  │  └─────────────────────────────────────┘  │
│  Axios        │  │  ┌──────────────┐  ┌──────────────────┐   │
└───────────────┘  │  │   Celery     │  │  Celery Beat     │   │
                   │  │   (Worker)   │  │  (Scheduler)     │   │
                   │  └──────┬───────┘  └────────┬─────────┘   │
                   └─────────┼───────────────────┼─────────────┘
                             │                   │
┌────────────────────────────▼───────────────────▼─────────────┐
│                       FastAPI Agents                          │
│                                                               │
│  /api/agents/invoke   /api/agents/models                      │
│                                                               │
│  graphs/ (LangGraph)  chains/ (LCEL)  tools/  memory/ (RAG)  │
│  tasks/ (Celery async wrappers)                               │
└───────────────────────────┬───────────────────────────────────┘
                            │
              ┌─────────────┼──────────────┐
              │             │              │
   ┌──────────▼──┐  ┌───────▼─────┐  ┌────▼─────────┐
   │ PostgreSQL  │  │    Redis    │  │    Ollama    │
   │ + pgvector  │  │   (Cache /  │  │  (LLM/Embed) │
   │             │  │   Celery /  │  │              │
   └─────────────┘  │  Sessions)  │  └──────────────┘
                    └─────────────┘
```

---

## Service Inventory

| Container | Image / Build context | Internal port | Purpose |
|-----------|----------------------|---------------|---------|
| `nginx` | `nginx/` | 80, 443 | Reverse proxy, SSL termination |
| `api` | `apps/api/` | 8000 | Django REST API + admin |
| `celery` | `apps/api/` | — | Async task worker |
| `celery-beat` | `apps/api/` | — | Periodic task scheduler |
| `agents` | `apps/agents/` | 8001 | FastAPI AI agent layer |
| `frontend` | `apps/frontend/` | 5173 (dev) | React/Vite SPA |
| `db` | `pgvector/pgvector:pg16` | 5432 | PostgreSQL + pgvector extension |
| `redis` | `redis:7-alpine` | 6379 | Cache, Celery broker, sessions |
| `ollama` *(optional)* | `ollama/ollama:latest` | 11434 | Local LLM runtime (container mode) |

All containers share one Docker network (`{PROJECT_NAME}_network`). Service names are used as hostnames — e.g., `db`, `redis`, `agents`.

---

## Django API (`apps/api/`)

### Settings Split

```
config/settings/
├── base.py         # Everything shared: DB, cache, JWT, Celery, DRF, logging
├── development.py  # DEBUG=True, console email backend, relaxed CORS
└── production.py   # DEBUG=False, Gunicorn workers, HSTS, Sentry hook
```

`DJANGO_SETTINGS_MODULE` is injected via the container env file; the entrypoint never hardcodes it.

### Installed Apps

```python
DJANGO_APPS      = [admin, auth, contenttypes, sessions, messages, staticfiles]
THIRD_PARTY_APPS = [rest_framework, simplejwt, simplejwt.token_blacklist,
                    drf_spectacular, corsheaders, django_celery_beat]
LOCAL_APPS       = [accounts, core, health]
```

### `accounts` App

Responsibility: custom User model, JWT auth endpoints.

| File | Role |
|------|------|
| `models.py` | `User` — email as `USERNAME_FIELD`, no username field |
| `managers.py` | `UserManager` — `create_user` / `create_superuser` |
| `serializers.py` | `RegisterSerializer`, `UserSerializer`, `CustomTokenObtainPairSerializer` |
| `views.py` | `RegisterView`, `LoginView`, `RefreshView`, `LogoutView`, `ProfileView` |
| `urls.py` | Mounts all above under `/api/auth/` |

The `User` model uses a UUID primary key inherited from nothing (plain Django UUID is added explicitly). The `LoginView` returns `{ access, refresh, user }` in a single response so the frontend can populate the auth store without a second request.

### `core` App

Shared infrastructure consumed by all other apps; contains no endpoints.

| Class | Base | What it adds |
|-------|------|-------------|
| `TimeStampedModel` | `models.Model` | UUID PK, `created_at`, `updated_at` |
| `SoftDeleteModel` | `TimeStampedModel` | `is_deleted`, `deleted_at`, `soft_delete()`, `restore()` |
| `StandardPagination` | `PageNumberPagination` | 20 per page, up to 100 |
| `SmallPagination` | `PageNumberPagination` | 10 per page, up to 50 |
| `LargePagination` | `PageNumberPagination` | 50 per page, up to 200 |
| `IsOwner` | `BasePermission` | Checks `obj.user` or `obj.owner` matches `request.user` |
| `IsAdminOrReadOnly` | `BasePermission` | Safe methods open; writes require `is_staff` |
| `custom_exception_handler` | DRF hook | Wraps all errors in `{"error": {"code", "message", "details"}}` |
| `ServiceUnavailable` | `APIException` | 503 for external dependency failures |

### `health` App

A single `HealthCheckView` (`GET /api/health/`) that probes each backend service and returns:

```json
{
  "status": "healthy | degraded",
  "timestamp": "<ISO-8601>",
  "version": "1.0.0",
  "services": {
    "database": "ok | error: ...",
    "redis":    "ok | error: ...",
    "celery":   "ok | error: no workers",
    "ollama":   "ok | unavailable"
  }
}
```

Ollama failure does **not** mark the overall status as `degraded` (it is optional). All other failures do.

### JWT Configuration

```
Access token lifetime:   30 minutes
Refresh token lifetime:  7 days
Rotation:                enabled (new refresh issued on each use)
Blacklisting:            enabled (old refresh invalidated after rotation)
Algorithm:               HS256
```

### Celery

`config/celery.py` creates the Celery app and points it at Django settings (namespace `CELERY`). `app.autodiscover_tasks()` scans every installed app for a `tasks` module.

Celery Beat uses `django_celery_beat.schedulers:DatabaseScheduler` — schedules are stored in PostgreSQL and editable from the Django admin.

Redis DB indices:
- `0` — Django cache
- `1` — Celery broker + results
- `2` — Session store

---

## FastAPI Agents (`apps/agents/`)

### App Factory (`main.py`)

Creates the FastAPI application, attaches CORS middleware (origins sourced from `DJANGO_CORS_ORIGINS`), registers the `/api/agents/` router, and exposes a lightweight `/health` endpoint.

### Configuration (`config/`)

| Function | Returns | Env vars consumed |
|----------|---------|-------------------|
| `get_llm(model?)` | `ChatOllama` | `OLLAMA_BASE_URL`, `OLLAMA_DEFAULT_MODEL` |
| `get_embeddings(model?)` | `OllamaEmbeddings` | `OLLAMA_BASE_URL`, `OLLAMA_EMBEDDING_MODEL` |

`AGENT_SETTINGS` dict exposes `max_iterations`, `max_execution_time`, and `verbose` (auto-enabled in development).

### Routes (`config/routes.py`)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/agents/invoke` | Invoke an agent; accepts `message`, `conversation_id?`, `model?` |
| `GET` | `/api/agents/models` | Proxy to Ollama `/api/tags` — lists available models |

### Extension Directories

| Directory | Purpose |
|-----------|---------|
| `graphs/` | LangGraph `StateGraph` definitions — multi-step, cyclical agent workflows |
| `chains/` | LangChain LCEL chains — linear prompt→LLM→parser pipelines |
| `tools/` | Custom `@tool`-decorated functions the agent can call |
| `memory/` | pgvector-backed `PGVector` retrieval chains for RAG |
| `tasks/` | Celery task wrappers so long-running agents offload to the worker |

---

## React Frontend (`apps/frontend/`)

### Entry Points

```
index.html          ← Vite HTML template
src/main.tsx        ← React root; wraps app in QueryClientProvider + BrowserRouter
src/App.tsx         ← Theme provider + AppRouter
src/router/         ← Route definitions + AppRouter component
```

### Routing (`src/router/`)

React Router v6. All routes are wrapped in `PageWrapper` which handles the Navbar and page-level animated transitions via Framer Motion.

| Path | Component | Auth required |
|------|-----------|---------------|
| `/` | `Home` | No |
| `/login` | `Login` | No (redirect if already authed) |
| `/register` | `Register` | No |
| `/dashboard` | `Dashboard` | Yes |

### State Management (`src/stores/`)

Three Zustand stores:

| Store | Persisted? | State held |
|-------|-----------|-----------|
| `authStore` | Yes (`groupsync-os-auth` in localStorage) | `user`, `accessToken`, `refreshToken`, `isAuthenticated` |
| `themeStore` | Yes | `theme` (`light` / `dark`) |
| `uiStore` | No | Transient UI state (loading, modals, etc.) |

### API Client (`src/api/client.ts`)

An Axios instance configured with:
- `baseURL: '/api'` (relative — works through Nginx)
- Request interceptor — injects `Authorization: Bearer <access>` from auth store
- Response interceptor — on `401`, silently calls `/api/auth/refresh/`, updates tokens, retries the original request once; on second failure, calls `logout()` and rejects

Endpoint modules alongside `client.ts`:
- `auth.ts` — `login()`, `register()`, `logout()`, `getProfile()`
- `health.ts` — `getHealth()`

### UI Components

Built on **shadcn/ui** (Radix UI primitives + Tailwind CSS). Component files live in `src/components/ui/`. Drop new shadcn components in with `npx shadcn-ui@latest add <component>` and they appear in that directory automatically.

Layout components (`src/components/layout/`) — `Navbar`, `PageWrapper`.

Animations are handled by **Framer Motion** (page transitions, component mounts) and **Anime.js** for more complex timeline animations. Shared motion variants live in `src/animations/variants.ts`.

---

## Nginx (`nginx/`)

Two configs are mounted at runtime:

| File | Used in | Key differences |
|------|---------|----------------|
| `nginx.dev.conf` | Development | Proxies `/` to Vite HMR server at `frontend:5173` |
| `nginx.prod.conf` | Production | Serves pre-built `dist/` static files; HTTPS with Let's Encrypt; HSTS |

`conf.d/security.conf` is included by both — sets `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Content-Security-Policy`.

Proxy rules (both environments):

```nginx
location /api/agents/ { proxy_pass http://agents:8001; }
location /api/        { proxy_pass http://api:8000; }
location /static/     { alias /app/staticfiles/; }
location /            { proxy_pass http://frontend:5173; }  # dev
                      { root /app/dist; try_files $uri /index.html; }  # prod
```

---

## Key Data Flows

### Authentication

```
Browser
  │ POST /api/auth/login/ {email, password}
  ▼
Nginx → Django LoginView
  │ validates credentials, issues JWT pair
  ▼
Response: {access, refresh, user}
  │
  ├─ authStore.setAuth(user, access, refresh)  ← persisted to localStorage
  │
  └─ Subsequent requests: Authorization: Bearer <access>
       │ (Axios request interceptor)
       ▼
       On 401 → POST /api/auth/refresh/ {refresh}
              → new {access, refresh} → retry original request
              → if refresh expired → authStore.logout()
```

### Agent Invocation

```
Frontend
  │ POST /api/agents/invoke {message, conversation_id?, model?}
  ▼
Nginx → FastAPI /api/agents/invoke
  │ loads ChatOllama (model from request or OLLAMA_DEFAULT_MODEL)
  │ invokes chain / graph
  │ optionally writes context to pgvector (memory/)
  │ for long tasks: offloads to Celery task (tasks/)
  ▼
Response: {response, conversation_id?, metadata}
```

### Health Check

```
Frontend Dashboard (TanStack Query, polling interval)
  │ GET /api/health/
  ▼
Nginx → Django HealthCheckView
  │ SELECT 1 → PostgreSQL
  │ cache.set/get → Redis
  │ celery.control.inspect().active() → Celery
  │ GET /api/tags → Ollama
  ▼
Response: {status, timestamp, version, services{}}
  │
  └─ Dashboard renders per-service status cards
```

---

## Environment Variables Reference

All variables live in `.env.dev` / `.env.prod` (generated by `scripts/setup.sh`). Docker Compose substitutes them into service definitions via `env_file`.

| Variable | Default | Notes |
|----------|---------|-------|
| `DJANGO_SECRET_KEY` | — | Auto-generated; 50-char URL-safe token |
| `DJANGO_DEBUG` | `True` / `False` | Set by environment |
| `DJANGO_SETTINGS_MODULE` | `config.settings.development` | Switched per environment |
| `POSTGRES_DB` | `groupsync-os_db` | Database name |
| `POSTGRES_USER` | `groupsync-os_user` | Database user |
| `POSTGRES_PASSWORD` | — | Min 16 chars |
| `REDIS_PASSWORD` | — | Min 8 chars |
| `OLLAMA_BASE_URL` | `http://host.docker.internal:11434` | `http://ollama:11434` in container mode |
| `OLLAMA_DEFAULT_MODEL` | `llama3.2` | Any model pulled in Ollama |
| `OLLAMA_EMBEDDING_MODEL` | `nomic-embed-text` | Used for pgvector RAG |
| `CELERY_CONCURRENCY` | `4` | Worker processes |
| `PGVECTOR_DIMENSION` | `1536` | Must match the embedding model output size |
| `LANGCHAIN_TRACING_V2` | `false` | Enable LangSmith observability |
| `SENTRY_DSN` | — | Production error tracking |
