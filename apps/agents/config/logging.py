"""
GROUPSYNC OS — Agents Service Logging Configuration
Production-grade logging setup for the FastAPI agents service.
"""
import json
import logging
import logging.config
import os
import sys
import time
import uuid
from typing import Any, Dict, Optional

from fastapi import Request

# Get environment
AGENTS_ENV = os.environ.get("AGENTS_ENV", "production").lower()
AGENTS_LOG_LEVEL = os.environ.get("AGENTS_LOG_LEVEL", "INFO" if AGENTS_ENV == "production" else "DEBUG").upper()
AGENTS_LOG_JSON = os.environ.get("AGENTS_LOG_JSON", "true" if AGENTS_ENV == "production" else "false").lower() == "true"

# Global request ID storage (similar to Django's thread-local)
_request_id_storage = {}


def get_request_id() -> Optional[str]:
    """Get current request ID from storage."""
    import threading

    thread_id = threading.current_thread().ident
    return _request_id_storage.get(thread_id)


def set_request_id(request_id: str) -> None:
    """Set request ID for current context."""
    import threading

    thread_id = threading.current_thread().ident
    _request_id_storage[thread_id] = request_id


def clear_request_id() -> None:
    """Clear request ID from current context."""
    import threading

    thread_id = threading.current_thread().ident
    if thread_id in _request_id_storage:
        del _request_id_storage[thread_id]


class StructuredJSONFormatter(logging.Formatter):
    """
    JSON formatter for structured logging in FastAPI.

    Converts log records to JSON objects for easy parsing by log aggregation
    systems like ELK, Splunk, or cloud provider logging services.
    """

    def __init__(self, service_name: str = "groupsync-os-agents"):
        super().__init__()
        self.service_name = service_name
        self.hostname = os.environ.get("HOSTNAME", "unknown")
        self.environment = AGENTS_ENV

    def format(self, record: logging.LogRecord) -> str:
        """Format the log record as a JSON string."""
        # Build base log entry
        log_entry = {
            "timestamp": self.formatTime(record, "%Y-%m-%dT%H:%M:%S.%fZ"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno,
            "process_id": record.process,
            "process_name": record.processName,
            "thread_id": record.thread,
            "thread_name": record.threadName,
            "service": self.service_name,
            "environment": self.environment,
            "hostname": self.hostname,
        }

        # Add exception info if present
        if record.exc_info:
            log_entry["exception"] = {
                "type": record.exc_info[0].__name__ if record.exc_info[0] else None,
                "message": str(record.exc_info[1]) if record.exc_info[1] else None,
                "traceback": self.formatException(record.exc_info),
            }

        # Add request context if present
        request_id = getattr(record, "request_id", get_request_id())
        if request_id:
            log_entry["request_id"] = request_id

        if hasattr(record, "user_id"):
            log_entry["user_id"] = record.user_id
        if hasattr(record, "ip_address"):
            log_entry["ip_address"] = record.ip_address
        if hasattr(record, "user_agent"):
            log_entry["user_agent"] = record.user_agent
        if hasattr(record, "method"):
            log_entry["http_method"] = record.method
        if hasattr(record, "path"):
            log_entry["http_path"] = record.path
        if hasattr(record, "status_code"):
            log_entry["http_status_code"] = record.status_code

        return json.dumps(log_entry, default=str, indent=None)


class RequestLoggingMiddleware:
    """
    FastAPI middleware for automatic request/response logging.

    Captures request information, correlates logs with request IDs,
    and measures response times.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        """Process request with logging."""
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        # Create request object
        request = Request(scope)

        # Generate or retrieve correlation ID
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        set_request_id(request_id)

        # Start timing
        start_time = time.time()

        try:
            # Process the request
            await self.app(scope, receive, send)

            # Calculate duration
            duration = (time.time() - start_time) * 1000  # ms

            # Log the request
            self._log_request(request, duration)

        except Exception as e:
            # Log the exception
            self._log_exception(request, e, time.time() - start_time)
            raise

        finally:
            # Clean up context
            clear_request_id()

    def _log_request(self, request: Request, duration: float) -> None:
        """Log a successful request."""
        logger = logging.getLogger("agents.request")

        # Determine log level based on status code
        # Note: We can't easily get status code in FastAPI middleware
        # This would require wrapping the response object
        logger.debug(
            f"{request.method} {request.url.path} completed in {duration:.2f}ms",
            extra={
                "request_id": get_request_id(),
                "ip_address": request.client.host if request.client else None,
                "user_agent": request.headers.get("user-agent", ""),
                "method": request.method,
                "path": request.url.path,
                "duration_ms": round(duration, 2),
            },
        )

    def _log_exception(self, request: Request, exception: Exception, duration: float) -> None:
        """Log an exception with full context."""
        logger = logging.getLogger("agents.error")

        import traceback

        traceback_str = "".join(traceback.format_exception(type(exception), exception, exception.__traceback__))

        logger.error(
            f"{request.method} {request.url.path} failed in {duration:.2f}ms - {type(exception).__name__}: {exception}",
            extra={
                "request_id": get_request_id(),
                "ip_address": request.client.host if request.client else None,
                "user_agent": request.headers.get("user-agent", ""),
                "method": request.method,
                "path": request.url.path,
                "duration_ms": round(duration, 2),
                "exception_type": type(exception).__name__,
                "exception_message": str(exception),
                "traceback": traceback_str,
            },
        )


def configure_logging() -> None:
    """Configure logging for the agents service."""
    # Clear any existing handlers
    logging.root.handlers = []

    # Configure formatters
    if AGENTS_LOG_JSON:
        formatter = StructuredJSONFormatter()
    else:
        formatter = logging.Formatter(
            "%(levelname)s - %(name)s - %(message)s"
        )

    # Configure console handler
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setFormatter(formatter)
    console_handler.setLevel(AGENTS_LOG_LEVEL)

    # Add handler to root logger
    logging.root.addHandler(console_handler)
    logging.root.setLevel(AGENTS_LOG_LEVEL)

    # Configure specific loggers
    logging.getLogger("uvicorn").setLevel(logging.WARNING)
    logging.getLogger("uvicorn.error").setLevel(logging.INFO)
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)

    logging.getLogger("agents").setLevel(AGENTS_LOG_LEVEL)
    logging.getLogger("agents.request").setLevel(logging.INFO)
    logging.getLogger("agents.error").setLevel(logging.ERROR)

    # Log configuration
    logging.info(
        "Logging configured",
        extra={
            "level": AGENTS_LOG_LEVEL,
            "json_format": AGENTS_LOG_JSON,
            "environment": AGENTS_ENV,
        },
    )


def get_logger(name: str) -> logging.Logger:
    """Get a configured logger with the given name."""
    logger = logging.getLogger(name)
    return logger


def log_request(request_id: str, level: int, message: str, **kwargs) -> None:
    """
    Log a message with automatic request context.

    Args:
        request_id: The request correlation ID
        level: Log level
        message: Log message
        **kwargs: Additional context fields
    """
    logger = logging.getLogger("agents.request")
    set_request_id(request_id)

    extra = {"request_id": request_id}
    extra.update(kwargs)

    logger.log(level, message, extra=extra)
