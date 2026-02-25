# Logging Infrastructure

**Last updated**: 2026-02-24
**Status**: Partial implementation — functional but missing coverage in several critical areas

---

## Table of Contents

1. [Current State](#1-current-state)
2. [What Exists Today](#2-what-exists-today)
3. [Gaps & Problems](#3-gaps--problems)
4. [Industry Standards](#4-industry-standards)
5. [Recommended Improvements](#5-recommended-improvements)
6. [Implementation Guide](#6-implementation-guide)

---

## 1. Current State

GroupSync OS is a monorepo with three services: a Django REST API (`apps/api`), a FastAPI agents layer (`apps/agents`), and a React frontend (`apps/frontend`). Logging coverage is uneven across these services.

| Service | Logging | Error Tracking | Request Logging | Structured JSON |
|---|---|---|---|---|
| Django API | Configured | Sentry (prod) | None | No |
| FastAPI Agents | None | None | None | No |
| React Frontend | None | None | None | No |

---

## 2. What Exists Today

### 2.1 Django API — `apps/api`

The most complete logging setup lives here, using Python's built-in `logging` module configured via Django's `LOGGING` dict.

**Base configuration** (`apps/api/config/settings/base.py:209–247`):

```python
LOG_LEVEL = os.environ.get("LOG_LEVEL", "INFO")

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "{levelname} {asctime} {module} {process:d} {thread:d} {message}",
            "style": "{",
        },
        "simple": {
            "format": "{levelname} {asctime} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
    },
    "root": {"handlers": ["console"], "level": LOG_LEVEL},
    "loggers": {
        "django": {"handlers": ["console"], "level": LOG_LEVEL, "propagate": False},
        "django.request": {"handlers": ["console"], "level": "ERROR", "propagate": False},
    },
}
```

**Development override** (`apps/api/config/settings/development.py:45`):
```python
LOGGING["root"]["level"] = "DEBUG"
```

**Production override** (`apps/api/config/settings/production.py:38–54`):
```python
LOG_LEVEL = os.environ.get("LOG_LEVEL", "WARNING")

import sentry_sdk
sentry_sdk.init(
    dsn=os.environ.get("SENTRY_DSN", ""),
    integrations=[DjangoIntegration(), CeleryIntegration(), RedisIntegration()],
    environment=os.environ.get("SENTRY_ENVIRONMENT", "production"),
    traces_sample_rate=0.1,
    send_default_pii=False,
)
```

**What works well:**
- Log level is env-configurable (`LOG_LEVEL`)
- Verbose format includes PID and thread ID — useful for concurrent workloads
- `disable_existing_loggers: False` preserves third-party library logs
- Sentry covers unhandled exceptions in production with Django, Celery, and Redis integrations
- PII is not sent to Sentry (`send_default_pii=False`)

**What is missing:**
- No JSON formatter — logs are plain text strings, making them hard to parse programmatically
- No request/response logging middleware — HTTP calls are invisible unless they throw an error
- `django.request` only logs at `ERROR` level, so 4xx responses are not captured
- No named logger usage in application code — all logs go through the root logger with no module attribution
- No log correlation (request ID, user ID, trace ID)

### 2.2 Sentry

Sentry is the only production-grade observability tool in the stack.

| Setting | Value | Note |
|---|---|---|
| `traces_sample_rate` | `0.1` (10%) | Captures 1-in-10 requests for performance tracing |
| `send_default_pii` | `False` | Strips user IPs, headers with credentials |
| `environment` | Env var `SENTRY_ENVIRONMENT` | Separates prod from staging events |
| Integrations | Django, Celery, Redis | Auto-instruments these layers |

Sentry will catch unhandled exceptions automatically. It will NOT capture:
- Exceptions that are caught and swallowed silently
- Business logic errors that don't raise exceptions
- Frontend errors (no SDK installed)
- Agent service errors (no SDK installed)

### 2.3 FastAPI Agents — `apps/agents`

No logging is configured. The service catches exceptions but only converts them to HTTP responses without recording any context:

```python
# apps/agents/config/routes.py:41–42
except Exception as e:
    raise HTTPException(status_code=500, detail=str(e))
```

This means all LangChain chain executions, Ollama model calls, and tool invocations are completely invisible. There is no way to debug agent behavior without attaching a debugger or adding ad-hoc prints.

### 2.4 React Frontend — `apps/frontend`

No logging or error tracking. There are no `console.log` calls, no error boundaries that report externally, and no Sentry or similar SDK installed. Frontend crashes and API errors silently fail from an observability standpoint.

### 2.5 Environment Variables

```bash
# .env.dev
LOG_LEVEL=INFO

# .env.prod
LOG_LEVEL=INFO          # Note: production.py overrides this default to WARNING
SENTRY_DSN=
SENTRY_ENVIRONMENT=production
```

Note: `.env.prod` sets `LOG_LEVEL=INFO` but `production.py` defaults to `WARNING` when `LOG_LEVEL` is unset. If the env var is actually set to `INFO`, it will use `INFO`. Double-check this is intentional.

### 2.6 Known Anti-Patterns in the Codebase

These are specific places where logging is absent or wrong:

**Silent exception swallowing** (`apps/api/accounts/views.py:90–94`):
```python
except Exception:
    return Response({"detail": "Invalid or expired token."}, status=400)
```
The original exception is dropped entirely. There is no way to know if this is a JWT decode error, a DB timeout, or a programming mistake.

**`print()` in Celery tasks** (`apps/api/config/celery.py:18`):
```python
def debug_task(self):
    print(f"Request: {self.request!r}")
```
`print()` bypasses the logging system — it ignores log levels, formatters, and handlers. In production, this may appear as an unformatted line with no timestamp or severity.

**Health check errors swallowed into response body** (`apps/api/health/views.py:30–70`):
```python
except Exception as e:
    services["database"] = f"error: {str(e)}"
```
The error is serialized into a JSON response but never logged. If a health check is failing intermittently it will leave no trace.

---

## 3. Gaps & Problems

### Critical

- **Agent service has zero observability.** LangChain and Ollama are the core value-add of this product. Every chain run, tool call, token count, and failure is invisible.
- **Frontend has zero error reporting.** User-facing crashes are unknown until a user reports them.
- **Silent exceptions** exist in auth flows. A compromised or broken auth mechanism may fail quietly.

### Significant

- **No structured/JSON logging.** Plain text logs cannot be queried efficiently in any log aggregation tool (Datadog, Loki, CloudWatch, etc.). Parsing `"{levelname} {asctime} {module} ..."` with regexes is brittle.
- **No request ID / trace ID.** There is no correlation key to tie a frontend error to the API request that caused it, and that API request to an agent chain run. Debugging cross-service issues requires guessing from timestamps.
- **No HTTP request logging.** Successful requests leave no trace. There is no way to answer "how many requests did this endpoint serve in the last hour" from logs alone.

### Minor

- No named loggers in application code — all modules log through `root`, making it impossible to configure per-module log levels.
- Celery task `debug_task` uses `print()`.
- Log level inconsistency between `.env.prod` (`INFO`) and `production.py` default (`WARNING`).

---

## 4. Industry Standards

### 4.1 The Three Pillars of Observability

Modern production systems are understood through three complementary signals:

| Pillar | What it answers | Tools |
|---|---|---|
| **Logs** | What happened and when | ELK, Loki, CloudWatch, Datadog Logs |
| **Metrics** | How much / how often | Prometheus, Datadog Metrics, CloudWatch Metrics |
| **Traces** | Why it was slow / how services connected | Jaeger, Zipkin, Datadog APM, Sentry Perf |

Logs alone are not enough. This codebase currently has partial logs and partial traces (Sentry). Metrics are missing entirely.

### 4.2 Structured Logging

The industry standard for machine-readable logs is JSON — one JSON object per line. Every log entry should include a consistent set of fields:

```json
{
  "timestamp": "2026-02-24T14:23:01.456Z",
  "level": "ERROR",
  "logger": "api.accounts.views",
  "message": "Token validation failed",
  "service": "api",
  "environment": "production",
  "request_id": "a3f1b2c4",
  "user_id": "usr_123",
  "exception": "jwt.exceptions.ExpiredSignatureError: Signature has expired",
  "stack_trace": "..."
}
```

Why this matters:
- Any log aggregation tool can ingest, index, and query these fields natively
- You can filter `level:ERROR AND service:agents` across thousands of log lines in milliseconds
- You can alert on `count(level:ERROR) > 10 in 5 minutes`

### 4.3 Log Levels — Correct Usage

| Level | When to use | Examples |
|---|---|---|
| `DEBUG` | Detailed diagnostic data, dev only | Function entry/exit, variable values, SQL queries |
| `INFO` | Normal operational events | Request received, user logged in, task started |
| `WARNING` | Unexpected but recoverable | Deprecated feature used, retry attempt, rate limit approaching |
| `ERROR` | Something failed, needs attention | Unhandled exception, external service down, DB write failed |
| `CRITICAL` | System is in a broken state | Cannot connect to DB on startup, config missing |

Common mistakes:
- Using `ERROR` for expected business errors (e.g., "user not found" should be `INFO` or `WARNING`, not `ERROR`)
- Logging at `DEBUG` in production (performance impact, log volume explosion)
- Never logging `WARNING` — warnings are the most underused level

### 4.4 What to Log in a Web API

Every inbound HTTP request should produce at minimum one log line at `INFO`:

```
INFO  GET /api/v1/users/123  200  45ms  request_id=a3f1b2c4  user_id=usr_456
```

Every exception that is caught and handled should produce one `WARNING` or `ERROR` with the original exception attached, never swallowed silently.

Background tasks (Celery) should log:
- Task received (task ID, args summary)
- Task completed (task ID, duration)
- Task failed (task ID, exception, retry count)

AI/LLM calls should log:
- Model invoked (model name, prompt token count)
- Response received (completion token count, latency)
- Tool call made (tool name, args summary)
- Chain error (chain name, step, exception)

### 4.5 Correlation IDs / Request IDs

Every request entering the system should be assigned a unique ID (`X-Request-ID`). This ID should be:
1. Read from the incoming request header if provided by the client or load balancer
2. Generated if not present
3. Attached to every log line for the duration of that request
4. Returned in the response header so clients can reference it

This makes it possible to reconstruct the full lifecycle of one request across multiple log lines and multiple services.

### 4.6 Twelve-Factor App Logging

The [Twelve-Factor methodology](https://12factor.net/logs) says: **an app should write all logs to stdout as an unbuffered stream**. The execution environment (Docker, Kubernetes, systemd) is responsible for routing those logs to a destination.

This project follows this principle — all logs go to `StreamHandler` (stdout). This is correct. What's missing is the downstream routing and aggregation.

### 4.7 Sampling in Production

Logging every event at full fidelity in a high-traffic system is expensive. Industry practice:

| Signal | Strategy |
|---|---|
| Error logs | Always capture (100%) |
| Warning logs | Always capture (100%) |
| Info / request logs | Can be sampled at 10–50% for very high traffic |
| Debug logs | Never in production |
| Traces (APM) | 1–10% for high traffic; 100% for low traffic |
| Sentry errors | 100% (deduplicated by Sentry) |

The current `traces_sample_rate=0.1` in Sentry is appropriate for a system expecting significant traffic. For early-stage / low-traffic deployment, bump this to `1.0` to get full trace coverage.

---

## 5. Recommended Improvements

Listed in priority order.

### Priority 1 — Fix Silent Exceptions (no new dependencies)

Every `except Exception:` that swallows errors without logging them is a blind spot. Add a logger at the top of each module and log the exception before returning an error response.

```python
import logging
logger = logging.getLogger(__name__)

# Before:
except Exception:
    return Response({"detail": "Invalid or expired token."}, status=400)

# After:
except Exception:
    logger.warning("Token validation failed", exc_info=True)
    return Response({"detail": "Invalid or expired token."}, status=400)
```

### Priority 2 — Add JSON Structured Logging (minimal effort)

Replace the verbose text formatter with a JSON formatter using `python-json-logger`.

```bash
pip install python-json-logger
```

```python
# settings/base.py
"formatters": {
    "json": {
        "()": "pythonjsonlogger.jsonlogger.JsonFormatter",
        "format": "%(asctime)s %(name)s %(levelname)s %(message)s",
    },
},
"handlers": {
    "console": {
        "class": "logging.StreamHandler",
        "formatter": "json",
    },
},
```

This single change makes logs parseable by every major log aggregation tool immediately.

### Priority 3 — Add Request Logging Middleware (Django)

Add `django-request-logging` or a custom middleware that logs every HTTP request and response:

```python
# apps/api/core/middleware.py
import logging
import uuid
import time

logger = logging.getLogger("api.requests")

class RequestLoggingMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        request.request_id = request_id
        start = time.monotonic()

        response = self.get_response(request)

        duration_ms = int((time.monotonic() - start) * 1000)
        logger.info(
            "HTTP request",
            extra={
                "method": request.method,
                "path": request.path,
                "status_code": response.status_code,
                "duration_ms": duration_ms,
                "request_id": request_id,
            },
        )
        response["X-Request-ID"] = request_id
        return response
```

Add it to `MIDDLEWARE` in settings:
```python
MIDDLEWARE = [
    "apps.api.core.middleware.RequestLoggingMiddleware",
    # ... rest of middleware
]
```

### Priority 4 — Instrument the Agents Service

Add logging to `apps/agents` using Python's `logging` module with a JSON formatter.

```python
# apps/agents/main.py
import logging
from pythonjsonlogger import jsonlogger

handler = logging.StreamHandler()
handler.setFormatter(jsonlogger.JsonFormatter("%(asctime)s %(name)s %(levelname)s %(message)s"))
logging.basicConfig(handlers=[handler], level=logging.INFO)

logger = logging.getLogger("agents")
```

For LangChain chain runs, use callbacks:

```python
from langchain.callbacks.base import BaseCallbackHandler

class ChainLoggingHandler(BaseCallbackHandler):
    def __init__(self):
        self.logger = logging.getLogger("agents.chain")

    def on_chain_start(self, serialized, inputs, **kwargs):
        self.logger.info("Chain started", extra={"chain": serialized.get("name"), "input_keys": list(inputs.keys())})

    def on_chain_end(self, outputs, **kwargs):
        self.logger.info("Chain finished", extra={"output_keys": list(outputs.keys())})

    def on_chain_error(self, error, **kwargs):
        self.logger.error("Chain error", extra={"error": str(error)}, exc_info=True)

    def on_llm_start(self, serialized, prompts, **kwargs):
        self.logger.info("LLM call started", extra={"model": serialized.get("name"), "prompt_count": len(prompts)})

    def on_tool_start(self, serialized, input_str, **kwargs):
        self.logger.info("Tool invoked", extra={"tool": serialized.get("name")})
```

### Priority 5 — Add Sentry to Frontend

```bash
cd apps/frontend
npm install @sentry/react
```

```typescript
// apps/frontend/src/main.tsx
import * as Sentry from "@sentry/react";

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.MODE,
  tracesSampleRate: 0.1,
  integrations: [Sentry.browserTracingIntegration()],
});
```

Add to `.env.dev` / `.env.prod`:
```
VITE_SENTRY_DSN=
```

### Priority 6 — Add Sentry to Agents Service

```bash
pip install sentry-sdk[fastapi]
```

```python
# apps/agents/main.py
import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration

sentry_sdk.init(
    dsn=os.environ.get("SENTRY_DSN", ""),
    integrations=[FastApiIntegration()],
    environment=os.environ.get("SENTRY_ENVIRONMENT", "production"),
    traces_sample_rate=0.1,
)
```

### Priority 7 — Log Aggregation (infrastructure)

Once structured JSON logs are emitting to stdout from all three services, route them to a log aggregation backend:

**Self-hosted option (free):**
- **Grafana Loki** — lightweight, designed for container logs, queries with LogQL
- Deploy with Grafana for dashboards and Promtail as the log collector
- Add to `docker-compose.yml` as additional services

**Managed option:**
- **Datadog** — full observability platform (logs + metrics + traces + APM)
- **Axiom** — affordable, excellent DX for small teams
- **Better Stack (Logtail)** — good free tier, straightforward setup

For a Docker Compose deployment, Loki is the lowest-effort path to centralized logging.

---

## 6. Implementation Guide

### How to Add Logging to a New Module

1. Import and create a named logger at module level:
   ```python
   import logging
   logger = logging.getLogger(__name__)
   ```
   Using `__name__` gives you loggers like `api.accounts.views`, `agents.chain.executor`, etc. These are hierarchical — you can configure `api.accounts` separately from `api.payments`.

2. Use the right level:
   ```python
   logger.debug("Processing request payload: %s", payload)   # dev only
   logger.info("User %s logged in", user.id)                 # normal event
   logger.warning("Rate limit at 80%% for user %s", user.id) # degraded state
   logger.error("Payment failed for order %s", order.id, exc_info=True)  # needs attention
   ```

3. Always pass `exc_info=True` when logging inside an `except` block to capture the traceback:
   ```python
   try:
       result = risky_operation()
   except SomeError:
       logger.error("Operation failed", exc_info=True)
       raise  # or handle gracefully
   ```

4. Use `extra={}` to attach structured context:
   ```python
   logger.info("Request completed", extra={
       "request_id": request.request_id,
       "user_id": request.user.id,
       "duration_ms": duration_ms,
   })
   ```
   These fields appear as top-level keys in JSON output and are indexable in log aggregation tools.

5. Never use `print()` in application code. Never use f-strings as log messages — use `%` formatting or keyword args so that string interpolation only happens if the log level is actually active:
   ```python
   # Wrong:
   logger.debug(f"Processing {len(items)} items")  # always evaluates the f-string

   # Right:
   logger.debug("Processing %d items", len(items))  # only evaluates if DEBUG is active
   ```

### How to Add Context to All Logs in a Request

Use a logging filter to inject request context into every log line during a request:

```python
import logging
import threading

_local = threading.local()

class RequestContextFilter(logging.Filter):
    def filter(self, record):
        record.request_id = getattr(_local, "request_id", "-")
        record.user_id = getattr(_local, "user_id", "-")
        return True
```

In the request middleware, set `_local.request_id = request_id` at the start of each request and clear it afterward.

### Checklist Before Merging a PR

- [ ] New exception handlers log the exception before returning an error response
- [ ] No `print()` calls in application code
- [ ] Named loggers used (`logging.getLogger(__name__)`) not root logger calls
- [ ] No sensitive data (passwords, tokens, PII) in log messages
- [ ] DEBUG-level logs are not the only signal for important events
