"""
GROUPSYNC OS — Custom Logging Handlers
Production-grade handlers for database, file, and external service logging.
"""
import json
import logging
import os
import sys
import traceback
import uuid
from typing import Any, Dict, Optional

from django.conf import settings
from django.utils import timezone

from .models import LogEntry


class JSONFormatter(logging.Formatter):
    """
    JSON formatter for structured logging.

    Converts log records to JSON objects for easy parsing by log aggregation
    systems like ELK, Splunk, or cloud provider logging services.
    """

    def __init__(self, include_extra: bool = True, service_name: str = "groupsync-os"):
        super().__init__()
        self.include_extra = include_extra
        self.service_name = service_name
        self.hostname = os.environ.get("HOSTNAME", "unknown")
        self.environment = getattr(settings, "ENVIRONMENT", "production")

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

        # Add extra data if present and configured
        if self.include_extra and hasattr(record, "extra_data") and record.extra_data:
            log_entry["data"] = record.extra_data

        # Add request context if present
        if hasattr(record, "request_id"):
            log_entry["request_id"] = record.request_id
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


class DatabaseHandler(logging.Handler):
    """
    Handler that stores log records in the database.

    Useful for persistent log storage with query capabilities. Can be rate-limited
    to prevent database overload during high-volume logging scenarios.
    """

    def __init__(
        self,
        level: int = logging.DEBUG,
        rate_limit: Optional[int] = None,
        rate_period: int = 60,
    ):
        """
        Initialize the database handler.

        Args:
            level: Minimum log level to handle
            rate_limit: Maximum logs per rate_period (None for no limit)
            rate_period: Time window for rate limiting in seconds
        """
        super().__init__(level)
        self.rate_limit = rate_limit
        self.rate_period = rate_period
        self._log_count = 0
        self._period_start = None

    def emit(self, record: logging.LogRecord) -> None:
        """Emit a log record to the database."""
        try:
            # Check rate limit
            if self._is_rate_limited():
                return

            # Ensure we have a UUID
            if not hasattr(record, "uuid"):
                record.uuid = uuid.uuid4()

            # Create and save log entry
            log_entry = LogEntry.create_from_record(record)
            log_entry.save()

            # Increment count for rate limiting
            self._log_count += 1

        except Exception:
            # If saving to database fails, print to stderr
            self.handleError(record)

    def _is_rate_limited(self) -> bool:
        """Check if we're currently rate limited."""
        if self.rate_limit is None:
            return False

        now = timezone.now()
        if self._period_start is None:
            self._period_start = now
            return False

        # Reset period if expired
        elapsed = (now - self._period_start).total_seconds()
        if elapsed >= self.rate_period:
            self._period_start = now
            self._log_count = 0
            return False

        return self._log_count >= self.rate_limit

    def close(self) -> None:
        """Clean up handler resources."""
        self._log_count = 0
        self._period_start = None
        super().close()


class SentryHandler(logging.Handler):
    """
    Handler that sends log records to Sentry.

    Integrates with existing Sentry SDK to ensure all logs appear in Sentry
    with proper context and breadcrumbs.
    """

    def __init__(self, level: int = logging.ERROR):
        super().__init__(level)
        self._sentry_initialized = False
        self._client = None

    def emit(self, record: logging.LogRecord) -> None:
        """Emit a log record to Sentry."""
        if not self._should_send(record):
            return

        try:
            # Import Sentry SDK if available
            try:
                import sentry_sdk
                from sentry_sdk import capture_message, capture_exception

                # Add extra data to Sentry
                extra = {}
                if hasattr(record, "extra_data") and record.extra_data:
                    extra.update(record.extra_data)
                if hasattr(record, "request_id"):
                    extra["request_id"] = record.request_id
                if hasattr(record, "user_id"):
                    extra["user_id"] = record.user_id

                # Send to Sentry
                if record.exc_info:
                    capture_exception(record.exc_info[1], extra=extra)
                else:
                    capture_message(record.getMessage(), level=record.levelname.lower(), extra=extra)

            except ImportError:
                # Sentry SDK not available, ignore
                pass

        except Exception:
            self.handleError(record)

    def _should_send(self, record: logging.LogRecord) -> bool:
        """Determine if this record should be sent to Sentry."""
        # Only send ERROR and above
        return record.levelno >= logging.ERROR


class RequestHandler(logging.Handler):
    """
    Handler that sends log records to HTTP endpoints.

    Useful for sending logs to centralized logging services like Logstash,
    Datadog, or custom endpoints.
    """

    def __init__(
        self,
        url: str,
        method: str = "POST",
        level: int = logging.INFO,
        batch_size: int = 10,
        flush_interval: float = 5.0,
        headers: Optional[Dict[str, str]] = None,
        timeout: int = 5,
    ):
        super().__init__(level)
        self.url = url
        self.method = method
        self.batch_size = batch_size
        self.flush_interval = flush_interval
        self.headers = headers or {"Content-Type": "application/json"}
        self.timeout = timeout
        self._buffer: list = []
        self._last_flush = timezone.now()

    def emit(self, record: logging.LogRecord) -> None:
        """Buffer a log record for batch sending."""
        try:
            self._buffer.append(self.format(record))

            # Flush if batch is full
            if len(self._buffer) >= self.batch_size:
                self.flush()

        except Exception:
            self.handleError(record)

    def flush(self) -> None:
        """Send buffered logs to the endpoint."""
        if not self._buffer:
            return

        try:
            import urllib.request
            import urllib.error

            data = "\n".join(self._buffer).encode("utf-8")

            req = urllib.request.Request(self.url, data=data, headers=self.headers, method=self.method)

            with urllib.request.urlopen(req, timeout=self.timeout) as response:
                # Clear buffer on success
                self._buffer = []
                self._last_flush = timezone.now()

        except Exception:
            # Keep buffer on failure, will retry next flush
            self.handleError(None)

    def close(self) -> None:
        """Flush remaining logs and close."""
        self.flush()
        super().close()


class StructuredFilter(logging.Filter):
    """
    Filter that adds structured context to log records.

    Automatically adds request context, user information, and other
    structured data to log records for better traceability.
    """

    def __init__(self, context_provider: Optional[str] = None):
        super().__init__()
        self.context_provider = context_provider

    def filter(self, record: logging.LogRecord) -> bool:
        """Add structured context to the log record."""
        # Add UUID for correlation
        if not hasattr(record, "uuid"):
            record.uuid = uuid.uuid4()

        # Add timestamp in ISO format
        record.iso_timestamp = timezone.now().isoformat()

        # Add stack information for debug logs
        if record.levelno <= logging.DEBUG:
            record.stack_info = self.extract_stack_info()

        return True

    def extract_stack_info(self) -> Optional[str]:
        """Extract current stack information."""
        import traceback

        try:
            stack = traceback.format_stack(limit=10)
            return "".join(stack).rstrip()
        except Exception:
            return None


class ContextFilter(logging.Filter):
    """
    Filter that adds contextual data from a context provider.

    Allows dynamic addition of context like user_id, request_id, etc.
    from thread-local storage or other context providers.
    """

    def __init__(self, context_callback=None):
        super().__init__()
        self.context_callback = context_callback

    def filter(self, record: logging.LogRecord) -> bool:
        """Add context data from callback to the log record."""
        if self.context_callback:
            try:
                context = self.context_callback()
                if context:
                    for key, value in context.items():
                        setattr(record, key, value)
            except Exception:
                pass

        return True


# Convenience functions for creating standard handler configurations

def get_console_handler(
    level: int = logging.INFO,
    use_json: bool = False,
    service_name: str = "groupsync-os",
) -> logging.Handler:
    """Get a console handler with appropriate formatter."""
    handler = logging.StreamHandler(sys.stdout)
    handler.setLevel(level)

    if use_json:
        handler.setFormatter(JSONFormatter(service_name=service_name))
    else:
        handler.setFormatter(logging.Formatter("%(levelname)s - %(name)s - %(message)s"))

    return handler


def get_file_handler(
    filepath: str,
    level: int = logging.DEBUG,
    max_bytes: int = 10485760,  # 10MB
    backup_count: int = 5,
    use_json: bool = False,
) -> logging.Handler:
    """Get a rotating file handler."""
    from logging.handlers import RotatingFileHandler

    handler = RotatingFileHandler(filepath, maxBytes=max_bytes, backupCount=backup_count)
    handler.setLevel(level)

    if use_json:
        handler.setFormatter(JSONFormatter())
    else:
        handler.setFormatter(logging.Formatter("%(levelname)s - %(name)s - %(message)s"))

    return handler


def get_database_handler(
    level: int = logging.INFO,
    rate_limit: Optional[int] = None,
) -> DatabaseHandler:
    """Get a database handler for persistent logging."""
    return DatabaseHandler(level=level, rate_limit=rate_limit)
