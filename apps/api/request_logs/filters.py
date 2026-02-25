"""
FORGE — Custom Logging Filters
Filters for request context, correlation IDs, and log filtering.
"""
import logging
import threading
from contextvars import ContextVar
from typing import Any, Dict, Optional

# Thread-local storage for request context
_request_context = threading.local()


def get_request_context() -> Dict[str, Any]:
    """Get current request context from thread-local storage."""
    return getattr(_request_context, "context", {})


def set_request_context(context: Dict[str, Any]) -> None:
    """Set request context in thread-local storage."""
    _request_context.context = context


def clear_request_context() -> None:
    """Clear request context from thread-local storage."""
    if hasattr(_request_context, "context"):
        del _request_context.context


class RequestIdFilter(logging.Filter):
    """
    Filter that adds a unique request ID to log records.

    Generates a correlation ID for each request and includes it in
    all log entries during that request's lifecycle.
    """

    def __init__(self, request_id_header: str = "X-Request-ID"):
        super().__init__()
        self.request_id_header = request_id_header
        self._context_var = ContextVar("request_id", default=None)

    def filter(self, record: logging.LogRecord) -> bool:
        """Add request ID to log record if not already present."""
        if not hasattr(record, "request_id"):
            record.request_id = self._context_var.get()
        return True

    def set_request_id(self, request_id: Optional[str]) -> None:
        """Set the request ID for the current context."""
        self._context_var.set(request_id)

    def get_request_id(self) -> Optional[str]:
        """Get the current request ID."""
        return self._context_var.get()


class UserContextFilter(logging.Filter):
    """
    Filter that adds user context to log records.

    Extracts user information (ID, username, email) from the request
    or authentication context and adds it to log entries.
    """

    def __init__(self, user_id_field: str = "user_id", user_name_field: str = "username"):
        super().__init__()
        self.user_id_field = user_id_field
        self.user_name_field = user_name_field
        self._user_context = ContextVar("user_context", default=None)

    def filter(self, record: logging.LogRecord) -> bool:
        """Add user context to log record."""
        user_context = self._user_context.get()
        if user_context:
            for key, value in user_context.items():
                setattr(record, key, value)
        return True

    def set_user_context(self, user: Any) -> None:
        """Set user context from a user object."""
        if user is None:
            self._user_context.set(None)
            return

        context = {}
        if hasattr(user, "id"):
            context[self.user_id_field] = str(user.id)
        if hasattr(user, "username"):
            context[self.user_name_field] = user.username
        if hasattr(user, "email"):
            context["user_email"] = user.email

        self._user_context.set(context)

    def clear_user_context(self) -> None:
        """Clear user context."""
        self._user_context.set(None)


class LevelFilter(logging.Filter):
    """
    Filter that controls log levels per logger.

    Allows fine-grained control of which log levels are processed
    by specific loggers.
    """

    def __init__(self, logger_name: str, min_level: int, max_level: int):
        super().__init__()
        self.logger_name = logger_name
        self.min_level = min_level
        self.max_level = max_level

    def filter(self, record: logging.LogRecord) -> bool:
        """Filter log records based on level range."""
        if record.name != self.logger_name:
            return True  # Pass through for other loggers

        return self.min_level <= record.levelno <= self.max_level


class DuplicateFilter(logging.Filter):
    """
    Filter that removes duplicate log messages.

    Prevents flood of identical log messages while still allowing
    different messages to pass through.
    """

    def __init__(self, window_seconds: int = 60, max_duplicates: int = 10):
        super().__init__()
        self.window_seconds = window_seconds
        self.max_duplicates = max_duplicates
        self._messages: Dict[str, Dict] = {}
        self._lock = threading.Lock()

    def filter(self, record: logging.LogRecord) -> bool:
        """Filter duplicate messages."""
        message = record.getMessage()
        key = f"{record.name}:{message}"

        with self._lock:
            now = record.created
            if key in self._messages:
                msg_info = self._messages[key]
                elapsed = now - msg_info["last_time"]

                if elapsed < self.window_seconds:
                    msg_info["count"] += 1
                    # Only pass through if we haven't exceeded max duplicates
                    if msg_info["count"] > self.max_duplicates:
                        return False

                    # Add note about suppressed duplicates
                    if msg_info["count"] == self.max_duplicates:
                        record.duplicate_warning = True
                else:
                    # Reset for new window
                    self._messages[key] = {"count": 1, "last_time": now}
            else:
                self._messages[key] = {"count": 1, "last_time": now}

        return True


class FunctionCallFilter(logging.Filter):
    """
    Filter that adds function call information.

    Adds caller function name and path information for better debugging.
    """

    def filter(self, record: logging.LogRecord) -> bool:
        """Add function call information to log record."""
        if not hasattr(record, "func_name") or not record.funcName:
            try:
                import inspect

                frame = inspect.currentframe()
                if frame and frame.f_back:
                    record.funcName = frame.f_back.f_code.co_name
            except Exception:
                record.funcName = "<unknown>"

        return True


class ErrorDetailFilter(logging.Filter):
    """
    Filter that adds detailed error information.

    Extracts and formats exception details for better error tracking.
    """

    def filter(self, record: logging.LogRecord) -> bool:
        """Add error details if exception info is present."""
        if record.exc_info and not hasattr(record, "traceback"):
            import traceback

            record.traceback = "".join(traceback.format_exception(*record.exc_info))

        return True


def get_request_id_from_request(request) -> Optional[str]:
    """
    Extract request ID from Django request object.

    Checks for X-Request-ID header and generates one if not present.
    """
    if request is None:
        return None

    request_id = request.headers.get("X-Request-ID")
    if not request_id:
        import uuid

        request_id = str(uuid.uuid4())

    return request_id


def get_user_context_from_request(request) -> Optional[Dict]:
    """Extract user context from Django request object."""
    if request is None or not hasattr(request, "user"):
        return None

    user = request.user
    if not user or not user.is_authenticated:
        return None

    context = {}
    if hasattr(user, "id"):
        context["user_id"] = str(user.id)
    if hasattr(user, "username"):
        context["username"] = user.username
    if hasattr(user, "email"):
        context["user_email"] = user.email

    return context


def update_context_from_request(record: logging.LogRecord, request) -> None:
    """Update log record with context from Django request."""
    request_id = get_request_id_from_request(request)
    if request_id:
        record.request_id = request_id

    user_context = get_user_context_from_request(request)
    if user_context:
        for key, value in user_context.items():
            setattr(record, key, value)
