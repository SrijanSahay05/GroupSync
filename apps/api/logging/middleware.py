"""
FORGE — Request Logging Middleware
Django middleware for automatic request/response logging with correlation IDs.
"""
import logging
import time
import uuid
from typing import Any, Callable, Dict, Optional

from django.http import HttpRequest, HttpResponse
from django.utils import timezone

from .filters import (
    clear_request_context,
    get_request_id_from_request,
    get_user_context_from_request,
    set_request_context,
)
from .filters import RequestIdFilter
from .handlers import JSONFormatter

# Get the logger for this module
logger = logging.getLogger("django.request")

# Global request ID filter instance
_request_id_filter = None


def get_request_id_filter() -> Any:
    """Get or create the global request ID filter."""
    global _request_id_filter
    if _request_id_filter is None:
        _request_id_filter = RequestIdFilter()
    return _request_id_filter


class RequestLoggingMiddleware:
    """
    Middleware for automatic request/response logging.

    Captures request information, generates correlation IDs, measures
    response times, and logs errors with full context.
    """

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]):
        self.get_response = get_response
        self.request_id_filter = get_request_id_filter()
        self.json_formatter = JSONFormatter()

    def __call__(self, request: HttpRequest) -> HttpResponse:
        """Process request and response with logging."""
        # Start timing
        start_time = time.time()

        # Generate or retrieve correlation ID
        request_id = self._get_request_id(request)
        request.request_id = request_id

        # Set context for logging
        self._set_logging_context(request)

        try:
            # Process the request
            response = self.get_response(request)

            # Log successful request
            self._log_request(request, response, start_time)

            return response

        except Exception as e:
            # Log the exception
            self._log_exception(request, e, start_time)
            raise

        finally:
            # Clean up context
            self._clear_logging_context(request)

    def _get_request_id(self, request: HttpRequest) -> str:
        """Get or generate a request ID."""
        # Try to get from header
        request_id = get_request_id_from_request(request)
        if request_id:
            self.request_id_filter.set_request_id(request_id)
        else:
            # Generate new UUID
            request_id = str(uuid.uuid4())
            self.request_id_filter.set_request_id(request_id)

        return request_id

    def _set_logging_context(self, request: HttpRequest) -> None:
        """Set logging context from request."""
        # Set request context for filters
        context = {
            "request_id": request.request_id,
            "ip_address": self._get_client_ip(request),
            "user_agent": request.META.get("HTTP_USER_AGENT", ""),
            "method": request.method,
            "path": request.path,
        }

        # Add user context if authenticated
        if hasattr(request, "user") and request.user.is_authenticated:
            user_context = get_user_context_from_request(request)
            if user_context:
                context.update(user_context)

        set_request_context(context)

    def _clear_logging_context(self, request: HttpRequest) -> None:
        """Clear logging context after request."""
        clear_request_context()

    def _log_request(self, request: HttpRequest, response: HttpResponse, start_time: float) -> None:
        """Log a successful request."""
        duration = (time.time() - start_time) * 1000  # ms

        # Only log non-200 or error responses at INFO level
        # 200 OK can be DEBUG for high-traffic sites
        if response.status_code >= 500:
            log_func = logger.error
            level = logging.ERROR
        elif response.status_code >= 400:
            log_func = logger.warning
            level = logging.WARNING
        else:
            log_func = logger.debug if response.status_code == 200 else logger.info
            level = logging.INFO

        # Create log record with request context
        extra = {
            "uuid": uuid.uuid4(),
            "level": level,
            "logger": "django.request",
            "request_id": request.request_id,
            "ip_address": getattr(request, "ip_address", self._get_client_ip(request)),
            "user_agent": request.META.get("HTTP_USER_AGENT", ""),
            "method": request.method,
            "path": request.path,
            "status_code": response.status_code,
            "duration_ms": round(duration, 2),
            "response_size": len(response.content) if hasattr(response, "content") else 0,
        }

        message = f'{request.method} {request.path} {response.status_code} {duration:.2f}ms'

        log_func(message, extra=extra)

    def _log_exception(self, request: HttpRequest, exception: Exception, start_time: float) -> None:
        """Log an exception with full context."""
        duration = (time.time() - start_time) * 1000  # ms

        # Get traceback
        import traceback

        traceback_str = "".join(traceback.format_exception(type(exception), exception, exception.__traceback__))

        extra = {
            "uuid": uuid.uuid4(),
            "level": logging.ERROR,
            "logger": "django.request",
            "request_id": request.request_id,
            "ip_address": getattr(request, "ip_address", self._get_client_ip(request)),
            "user_agent": request.META.get("HTTP_USER_AGENT", ""),
            "method": request.method,
            "path": request.path,
            "status_code": 500,
            "duration_ms": round(duration, 2),
            "exception_type": type(exception).__name__,
            "exception_message": str(exception),
            "traceback": traceback_str,
        }

        logger.error(
            f'{request.method} {request.path} 500 {duration:.2fms} - {type(exception).__name__}: {exception}',
            extra=extra,
        )

    def _get_client_ip(self, request: HttpRequest) -> Optional[str]:
        """Get client IP address from request."""
        x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
        if x_forwarded_for:
            # Get first IP in chain (original client)
            return x_forwarded_for.split(",")[0].strip()
        return request.META.get("REMOTE_ADDR")


class LoggingContextMiddleware:
    """
    Middleware for managing logging context throughout request lifecycle.

    Ensures consistent context (request_id, user_id, etc.) is available
    for all log entries during a request.
    """

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        """Process request with logging context management."""
        # Generate request ID if not present
        if not hasattr(request, "request_id"):
            request.request_id = str(uuid.uuid4())

        # Store request ID for later use
        request_id_filter = get_request_id_filter()
        request_id_filter.set_request_id(request.request_id)

        # Process the request
        try:
            response = self.get_response(request)

            # Add request ID to response headers for client tracing
            response["X-Request-ID"] = request.request_id

            return response

        finally:
            # Clear context
            request_id_filter.set_request_id(None)
            clear_request_context()


class DatabaseLogMiddleware:
    """
    Middleware that stores request/response logs in the database.

    Stores each request as a LogEntry with full context for analysis.
    Can be combined with rate limiting to prevent database overload.
    """

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse], rate_limit: int = 100):
        self.get_response = get_response
        self.rate_limit = rate_limit
        self._request_count = 0

    def __call__(self, request: HttpRequest) -> HttpResponse:
        """Process request with database logging."""
        start_time = time.time()

        try:
            response = self.get_response(request)
            duration = (time.time() - start_time) * 1000

            # Store in database (with rate limiting)
            if self._should_log():
                self._log_to_database(request, response, duration)

            return response

        except Exception as e:
            duration = (time.time() - start_time) * 1000
            self._log_exception_to_database(request, e, duration)
            raise

    def _should_log(self) -> bool:
        """Check if we should log based on rate limit."""
        if self.rate_limit <= 0:
            return False

        self._request_count += 1
        if self._request_count >= self.rate_limit:
            self._request_count = 0
            return True

        return False

    def _log_to_database(self, request: HttpRequest, response: HttpResponse, duration: float) -> None:
        """Log request to database."""
        try:
            from .models import LogEntry

            user_id = None
            if hasattr(request, "user") and request.user.is_authenticated:
                user_id = str(request.user.id)

            LogEntry.objects.create(
                level=LogEntry.LEVEL_INFO if response.status_code < 400 else LogEntry.LEVEL_WARNING,
                logger="django.request",
                message=f"{request.method} {request.path} {response.status_code}",
                request_id=request.request_id,
                user_id=user_id,
                ip_address=getattr(request, "ip_address", None) or request.META.get("REMOTE_ADDR"),
                user_agent=request.META.get("HTTP_USER_AGENT", "")[:255],
                method=request.method,
                path=request.path[:255],
                status_code=response.status_code,
                extra_data={
                    "duration_ms": round(duration, 2),
                    "response_size": len(response.content) if hasattr(response, "content") else 0,
                },
            )
        except Exception:
            # Don't let logging fail the request
            pass

    def _log_exception_to_database(self, request: HttpRequest, exception: Exception, duration: float) -> None:
        """Log exception to database."""
        try:
            from .models import LogEntry

            import traceback

            traceback_str = "".join(traceback.format_exception(type(exception), exception, exception.__traceback__))

            user_id = None
            if hasattr(request, "user") and request.user.is_authenticated:
                user_id = str(request.user.id)

            LogEntry.objects.create(
                level=LogEntry.LEVEL_ERROR,
                logger="django.request",
                message=f"{request.method} {request.path} 500 - {type(exception).__name__}: {exception}",
                request_id=request.request_id,
                user_id=user_id,
                ip_address=getattr(request, "ip_address", None) or request.META.get("REMOTE_ADDR"),
                user_agent=request.META.get("HTTP_USER_AGENT", "")[:255],
                method=request.method,
                path=request.path[:255],
                status_code=500,
                traceback=traceback_str[:4000],  # Truncate long tracebacks
                extra_data={"duration_ms": round(duration, 2)},
            )
        except Exception:
            # Don't let logging fail the request
            pass


def log_request(message: str, level: int = logging.INFO, **context) -> None:
    """
    Helper function to log a message with automatic request context.

    Usage:
        from logging.middleware import log_request
        log_request("User performed action", user_id=user.id, action="login")

    Args:
        message: Log message
        level: Log level
        **context: Additional context fields to include
    """
    logger = logging.getLogger("django.request")
    extra = {}

    # Add context from request if available
    try:
        from django.http import HttpRequest

        # Try to get current request from thread-local storage
        # This would require integration with your request context provider
        pass
    except Exception:
        pass

    # Add provided context
    extra.update(context)

    logger.log(level, message, extra=extra)
