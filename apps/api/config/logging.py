"""
GROUPSYNC OS — Logging Configuration
Production-grade structured logging setup for Django.
"""
import os
from typing import Any, Dict

from .handlers import DatabaseHandler, JSONFormatter, get_console_handler, get_database_handler
from .middleware import get_request_id_filter

# Get environment
DJANGO_ENV = os.environ.get("DJANGO_ENV", "production").lower()
LOG_LEVEL = os.environ.get("LOG_LEVEL", "INFO" if DJANGO_ENV == "production" else "DEBUG").upper()
LOG_JSON = os.environ.get("LOG_JSON", "true" if DJANGO_ENV == "production" else "false").lower() == "true"
LOG_TO_DB = os.environ.get("LOG_TO_DATABASE", "true" if DJANGO_ENV == "production" else "false").lower() == "true"
DB_LOG_RATE_LIMIT = int(os.environ.get("DB_LOG_RATE_LIMIT", "100"))


def get_logging_config(service_name: str = "groupsync-os") -> Dict[str, Any]:
    """
    Get comprehensive logging configuration.

    Returns a Django LOGGING configuration dictionary with:
    - JSON formatting for production
    - Console output for development
    - Database logging for persistent storage
    - Proper log levels and filters
    """
    # Determine if we're in production
    is_production = DJANGO_ENV == "production"

    # Configure formatters
    formatters = {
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
        formatters["json"] = {
            "()": JSONFormatter,
            "service_name": service_name,
        }

    # Configure handlers
    handlers: Dict[str, Any] = {}

    # Always have console handler
    if LOG_JSON:
        handlers["console"] = {
            "class": "logging.StreamHandler",
            "formatter": "json",
            "level": LOG_LEVEL,
        }
    else:
        handlers["console"] = {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
            "level": LOG_LEVEL,
        }

    # Add database handler if enabled
    if LOG_TO_DB:
        handlers["database"] = {
            "()": DatabaseHandler,
            "level": "DEBUG",
            "rate_limit": DB_LOG_RATE_LIMIT,
        }

    # Add file handler for production
    if is_production:
        log_file = os.environ.get("LOG_FILE", "/var/log/groupsync-os/app.log")
        handlers["file"] = {
            "class": "logging.handlers.RotatingFileHandler",
            "filename": log_file,
            "maxBytes": 10485760,  # 10MB
            "backupCount": 5,
            "formatter": "json" if LOG_JSON else "verbose",
            "level": LOG_LEVEL,
        }

    # Configure loggers
    loggers: Dict[str, Any] = {
        # Django core loggers
        "django": {
            "handlers": ["console"],
            "level": "WARNING" if is_production else "DEBUG",
            "propagate": False,
        },
        "django.request": {
            "handlers": ["console"] + (["database"] if LOG_TO_DB else []) + (["file"] if is_production else []),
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
            "level": "WARNING" if is_production else "DEBUG",
            "propagate": False,
        },
        "django.db.backends": {
            "handlers": ["console"],
            "level": "WARNING" if is_production else "DEBUG",
            "propagate": False,
        },
        # Application loggers
        "apps": {
            "handlers": ["console"] + (["database"] if LOG_TO_DB else []) + (["file"] if is_production else []),
            "level": LOG_LEVEL,
            "propagate": False,
        },
        # Celery loggers
        "celery": {
            "handlers": ["console"] + (["database"] if LOG_TO_DB else []),
            "level": LOG_LEVEL,
            "propagate": False,
        },
        "celery.worker": {
            "handlers": ["console"] + (["database"] if LOG_TO_DB else []),
            "level": LOG_LEVEL,
            "propagate": False,
        },
        # Custom application loggers
        "accounts": {
            "handlers": ["console"] + (["database"] if LOG_TO_DB else []),
            "level": "INFO",
            "propagate": False,
        },
        "core": {
            "handlers": ["console"] + (["database"] if LOG_TO_DB else []),
            "level": LOG_LEVEL,
            "propagate": False,
        },
        "health": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
    }

    return {
        "version": 1,
        "disable_existing_loggers": False,
        "filters": {
            "request_id": {
                "()": "logging.middleware.RequestIdFilter",
            },
            "user_context": {
                "()": "logging.middleware.UserContextFilter",
            },
        },
        "formatters": formatters,
        "handlers": handlers,
        "root": {
            "handlers": ["console"] + (["database"] if LOG_TO_DB else []) + (["file"] if is_production else []),
            "level": LOG_LEVEL,
        },
        "loggers": loggers,
    }


# Default logging configuration
LOGGING = get_logging_config()

# Expose logging helpers for easy use
__all__ = [
    "LOGGING",
    "LOG_LEVEL",
    "get_logging_config",
    "get_console_handler",
    "get_database_handler",
]
