"""
GROUPSYNC OS — Logging Configuration
Production-grade structured logging setup for Django.

All handler/formatter/filter class references are string-based (dotted paths)
so Django's dictConfig can lazy-load them after the app registry is ready.
No model-importing modules are imported here at settings-load time.
"""
import os
from typing import Any, Dict

# Get environment
DJANGO_ENV = os.environ.get("DJANGO_ENV", "production").lower()
LOG_LEVEL = os.environ.get("LOG_LEVEL", "INFO" if DJANGO_ENV == "production" else "DEBUG").upper()
LOG_JSON = os.environ.get("LOG_JSON", "true" if DJANGO_ENV == "production" else "false").lower() == "true"
LOG_TO_DB = os.environ.get("LOG_TO_DATABASE", "false").lower() == "true"  # off by default — avoids cold-start race
DB_LOG_RATE_LIMIT = int(os.environ.get("DB_LOG_RATE_LIMIT", "100"))


def get_logging_config(service_name: str = "groupsync-os") -> Dict[str, Any]:
    """
    Get comprehensive logging configuration.

    All class references are string paths — Django dictConfig lazy-resolves
    them after the app registry is fully initialised, so no models are
    imported at settings-load time (which would raise AppRegistryNotReady).
    """
    is_production = DJANGO_ENV == "production"

    # ── Formatters ──────────────────────────────────────────────────────────
    formatters: Dict[str, Any] = {
        "verbose": {
            "format": "{levelname} {asctime} {module} {process:d} {thread:d} {name}: {message}",
            "style": "{",
        },
        "simple": {
            "format": "{levelname} {asctime} {message}",
            "style": "{",
        },
    }

    if LOG_JSON:
        # String-based reference → no import at settings time
        formatters["json"] = {
            "()": "request_logs.handlers.JSONFormatter",
            "service_name": service_name,
        }

    # ── Handlers ─────────────────────────────────────────────────────────────
    handlers: Dict[str, Any] = {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "json" if LOG_JSON else "verbose",
            "level": LOG_LEVEL,
        },
    }

    if LOG_TO_DB:
        # String-based reference — lazy loaded after app registry is ready
        handlers["database"] = {
            "()": "request_logs.handlers.DatabaseHandler",
            "level": "WARNING",  # Only warnings+ to DB to prevent write storms
            "rate_limit": DB_LOG_RATE_LIMIT,
        }

    if is_production:
        log_file = os.environ.get("LOG_FILE", "/var/log/groupsync-os/app.log")
        handlers["file"] = {
            "class": "logging.handlers.RotatingFileHandler",
            "filename": log_file,
            "maxBytes": 10485760,  # 10 MB
            "backupCount": 5,
            "formatter": "json" if LOG_JSON else "verbose",
            "level": LOG_LEVEL,
        }

    # ── Active handler list helpers ─────────────────────────────────────────
    db_handlers = ["database"] if LOG_TO_DB else []
    file_handlers = ["file"] if is_production else []

    # ── Loggers ──────────────────────────────────────────────────────────────
    loggers: Dict[str, Any] = {
        "django": {
            "handlers": ["console"],
            "level": "WARNING" if is_production else "INFO",
            "propagate": False,
        },
        "django.request": {
            "handlers": ["console"] + db_handlers + file_handlers,
            "level": "INFO",
            "propagate": False,
        },
        "django.server": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        "django.template": {
            "handlers": ["console"],
            "level": "WARNING",
            "propagate": False,
        },
        "django.db.backends": {
            "handlers": ["console"],
            "level": "WARNING" if is_production else "INFO",
            "propagate": False,
        },
        # App loggers
        "accounts": {
            "handlers": ["console"] + db_handlers,
            "level": "INFO",
            "propagate": False,
        },
        "core": {
            "handlers": ["console"] + db_handlers,
            "level": LOG_LEVEL,
            "propagate": False,
        },
        "health": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        "groupsync": {
            "handlers": ["console"] + db_handlers,
            "level": LOG_LEVEL,
            "propagate": False,
        },
        "celery": {
            "handlers": ["console"] + db_handlers,
            "level": LOG_LEVEL,
            "propagate": False,
        },
        "celery.worker": {
            "handlers": ["console"] + db_handlers,
            "level": LOG_LEVEL,
            "propagate": False,
        },
    }

    return {
        "version": 1,
        "disable_existing_loggers": False,
        # Filters also use string paths; applied to handlers/loggers if needed
        "filters": {},
        "formatters": formatters,
        "handlers": handlers,
        "root": {
            "handlers": ["console"] + db_handlers + file_handlers,
            "level": LOG_LEVEL,
        },
        "loggers": loggers,
    }


# Default logging configuration (built at import time — no DB references)
LOGGING = get_logging_config()

__all__ = [
    "LOGGING",
    "LOG_LEVEL",
    "get_logging_config",
]
