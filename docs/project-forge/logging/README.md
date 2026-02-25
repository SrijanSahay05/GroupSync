# GROUPSYNC OS Logging System

A production-grade, structured logging system for Django and FastAPI services.

## Overview

The GROUPSYNC OS logging system provides:

- **Structured JSON logging** for log aggregation systems (ELK, Splunk, CloudWatch)
- **Request correlation** via X-Request-ID header
- **Database-backed log storage** for historical analysis
- **Context-aware logging** with user, IP, and request metadata
- **Performance monitoring** with automatic duration tracking
- **Sentry integration** for error tracking

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Logging System Architecture                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐    │
│  │   Request    │────▶│  Middleware  │────▶│   Logger     │    │
│  │   Context    │     │  Filters     │     │    /         │    │
│  └──────────────┘     └──────────────┘     │   Handlers   │    │
│                                             │   /          │    │
│                                             └──────────────┘    │
│                                                    │            │
│                           ┌────────────────────────┼──────────┐  │
│                           │                        │          │  │
│                   ┌───────▼───────┐        ┌──────▼───────┐    │  │
│                   │   Console     │        │  Database    │    │  │
│                   │   Handler     │        │   Handler    │    │  │
│                   └───────────────┘        └──────────────┘    │  │
│                           │                        │            │  │
│                   ┌───────▼───────┐        ┌──────▼───────┐    │  │
│                   │   Sentry      │        │    File      │    │  │
│                   │   Handler     │        │   Handler    │    │  │
│                   └───────────────┘        └──────────────┘    │  │
│                                                                 │  │
└─────────────────────────────────────────────────────────────────┘  │
                                                                   │
┌──────────────────────────────────────────────────────────────────┘
│
│  ┌──────────────────┐
│  │  Log Entry Model │
│  │  (PostgreSQL)    │
│  └──────────────────┘
│
│  Fields:
│  - UUID, timestamp, level
│  - Logger name, message
│  - Request ID, User ID
│  - IP address, user agent
│  - HTTP method, path, status code
│  - Stack trace, extra JSON data
│  - Audit-specific fields
```

## Installation

The logging app is already configured in `INSTALLED_APPS`:

```python
INSTALLED_APPS = [
    # ...
    "logging",
]
```

Run migrations:

```bash
python manage.py migrate logging
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `LOG_LEVEL` | `INFO` (prod), `DEBUG` (dev) | Minimum log level |
| `LOG_JSON` | `true` (prod), `false` (dev) | Use JSON formatting |
| `LOG_TO_DATABASE` | `true` (prod), `false` (dev) | Store logs in database |
| `DB_LOG_RATE_LIMIT` | `100` | Max logs per request to database |
| `LOG_FILE` | `/var/log/groupsync-os/app.log` | Log file path (production) |

## Usage

### Basic Logging

```python
import logging

logger = logging.getLogger(__name__)

logger.info("User logged in", extra={"user_id": user.id})
logger.warning("Rate limit approaching", extra={"user_id": user.id, "requests": count})
logger.error("Database connection failed", exc_info=True)
```

### Context Managers

```python
from logging.middleware import log_context, log_duration

# Decorator for adding context
@log_context(action="process_order", order_id=order.id)
def process_order(order):
    # All logs in this function include action and order_id
    logger.info("Starting order processing")

# Context manager for duration tracking
with log_duration(logger, "Database query completed in {duration_ms:.2f}ms") as ctx:
    result = db.execute(query)
```

### Request Logging

The `RequestLoggingMiddleware` automatically:

1. Generates a unique `X-Request-ID` for each request
2. Captures user, IP, and request metadata
3. Logs request duration
4. Captures exceptions with full context

```python
# Request ID is available on the request object
def my_view(request):
    logger.info("Processing request", extra={"request_id": request.request_id})
```

### Database Logging

Query logs from the database:

```python
from logging.models import LogEntry

# Get recent errors
errors = LogEntry.get_errors(hours=24)

# Get logs by request
request_logs = LogEntry.get_by_request(request_id)

# Get logs by logger
app_logs = LogEntry.get_by_logger("apps.api.views")
```

### Celery Logging

Celery tasks automatically include task context:

```python
@app.task
def process_data(data_id):
    logger = logging.getLogger(__name__)
    logger.info("Processing data", extra={"data_id": data_id})
    # Logs automatically include task_id, task_name
```

## Log Entry Fields

### Common Fields
| Field | Type | Description |
|-------|------|-------------|
| `id` | UUID | Unique identifier |
| `created_at` | DateTime | Timestamp |
| `level` | Integer | Log level (50-0) |
| `logger` | String | Logger name |
| `message` | String | Log message |

### Request Context
| Field | Type | Description |
|-------|------|-------------|
| `request_id` | String | Correlation ID |
| `user_id` | String | User identifier |
| `ip_address` | String | Client IP |
| `user_agent` | String | Browser user agent |
| `method` | String | HTTP method |
| `path` | String | Request path |
| `status_code` | Integer | HTTP status |

### Additional Fields
| Field | Type | Description |
|-------|------|-------------|
| `traceback` | String | Stack trace |
| `extra_data` | JSON | Custom metadata |

## Middleware

### RequestLoggingMiddleware

Add to `MIDDLEWARE` in your settings:

```python
MIDDLEWARE = [
    "logging.middleware.RequestLoggingMiddleware",
    # ...
]
```

This middleware:
- Adds `request_id` attribute to requests
- Logs requests automatically
- Includes exception details
- Adds `X-Request-ID` response header

### DatabaseLogMiddleware

For database-backed logging:

```python
MIDDLEWARE = [
    "logging.middleware.DatabaseLogMiddleware",
    # ...
]
```

## Handlers

### JSONFormatter

Formats logs as JSON for aggregation:

```python
from logging.handlers import JSONFormatter

formatter = JSONFormatter(service_name="my-service")
handler.setFormatter(formatter)
```

### DatabaseHandler

Stores logs in the database:

```python
from logging.handlers import DatabaseHandler

handler = DatabaseHandler(rate_limit=100)
handler.setLevel(logging.INFO)
logger.addHandler(handler)
```

## Filters

### RequestIdFilter

Adds request IDs to log records:

```python
from logging.filters import RequestIdFilter

filter = RequestIdFilter()
logger.addFilter(filter)
```

### UserContextFilter

Adds user context to logs:

```python
from logging.filters import UserContextFilter

filter = UserContextFilter(user_id_field="user_id")
```

## Logging Configuration

### Development

```python
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": "DEBUG",
    },
}
```

### Production (JSON)

```python
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "json": {
            "()": "logging.handlers.JSONFormatter",
            "service_name": "groupsync-os",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "json",
        },
        "database": {
            "()": "logging.handlers.DatabaseHandler",
            "rate_limit": 100,
        },
    },
    "root": {
        "handlers": ["console", "database"],
        "level": "INFO",
    },
}
```

## Best Practices

1. **Use named loggers**: `logger = logging.getLogger(__name__)`
2. **Include context**: Always add `extra={"user_id": ...}` for user actions
3. **Use structured data**: Store complex data in `extra_data` JSON field
4. **Correlate requests**: Use `X-Request-ID` header for distributed tracing
5. **Log at appropriate levels**: DEBUG for development, INFO/WARNING for production
6. **Don't log secrets**: Filter sensitive data before logging

## Monitoring

### Log Aggregation

Send logs to ELK, Splunk, or CloudWatch:

```python
# Configure HTTP handler
handler = RequestHandler(
    url="https://log-aggregator.example.com/ingest",
    method="POST",
    batch_size=50,
    headers={"Authorization": "Bearer YOUR_TOKEN"},
)
```

### Alerting

Query for error spikes:

```python
from logging.models import LogEntry
from django.utils import timezone

cutoff = timezone.now() - timezone.timedelta(minutes=5)
error_count = LogEntry.objects.filter(
    level__gte=LogEntry.LEVEL_ERROR,
    created_at__gte=cutoff,
).count()

if error_count > 100:
    send_alert("High error rate detected")
```

## Migration Guide

### From Basic Django Logging

Replace your `LOGGING` configuration with:

```python
from .logging import LOGGING, LOG_LEVEL

LOGGING = LOGGING  # Uses production defaults
```

### Adding Request ID Header

```python
# In your API responses
response["X-Request-ID"] = request.request_id
```

## Changelog

- **1.0.0** - Initial production logging system
  - JSON structured logging
  - Database-backed storage
  - Request correlation
  - Middleware integration
  - Celery logging support
  - Audit logging models
