"""
FORGE — Logging Application
Production-grade structured logging system.

This package provides a comprehensive logging system including:
- JSON structured logging for log aggregation
- Database-backed log storage with Django models
- Request correlation via X-Request-ID header
- Custom handlers for database, Sentry, and HTTP endpoints
- Middleware for automatic request/response logging
- Context filters for adding user and request metadata

Usage:
    import logging
    from logging.handlers import DatabaseHandler, JSONFormatter

    logger = logging.getLogger(__name__)
    logger.info("Operation completed", extra={"user_id": user.id, "duration_ms": 42})
"""
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .handlers import (
        DatabaseHandler,
        JSONFormatter,
        RequestHandler,
        SentryHandler,
        StructuredFilter,
        get_console_handler,
        get_database_handler,
        get_file_handler,
    )
    from .filters import (
        ContextFilter,
        DuplicateFilter,
        LevelFilter,
        RequestIdFilter,
        UserContextFilter,
        clear_request_context,
        get_request_context,
        set_request_context,
    )
    from .middleware import (
        DatabaseLogMiddleware,
        LoggingContextMiddleware,
        RequestLoggingMiddleware,
        get_request_id_from_request,
        get_user_context_from_request,
        log_request,
        update_context_from_request,
    )
    from .models import AuditLog, LogEntry

__all__ = [
    # Handlers
    "DatabaseHandler",
    "JSONFormatter",
    "RequestHandler",
    "SentryHandler",
    "StructuredFilter",
    "get_console_handler",
    "get_database_handler",
    "get_file_handler",
    # Filters
    "ContextFilter",
    "DuplicateFilter",
    "LevelFilter",
    "RequestIdFilter",
    "UserContextFilter",
    "clear_request_context",
    "get_request_context",
    "set_request_context",
    # Middleware
    "DatabaseLogMiddleware",
    "LoggingContextMiddleware",
    "RequestLoggingMiddleware",
    "get_request_id_from_request",
    "get_user_context_from_request",
    "log_request",
    "update_context_from_request",
    # Models
    "AuditLog",
    "LogEntry",
]

# Version
__version__ = "1.0.0"
