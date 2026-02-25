"""
FORGE — Logging System Utilities
Helper functions and context managers for structured logging.
"""
import logging
import time
from contextlib import contextmanager
from typing import Any, Callable, Dict, Optional

# Re-export key components
from .filters import get_request_context, set_request_context, clear_request_context
from .handlers import JSONFormatter, DatabaseHandler
from .middleware import RequestLoggingMiddleware

# Create a default logger
logger = logging.getLogger(__name__)


def log_context(**context) -> Callable:
    """
    Context manager/decorator for adding logging context.

    Usage:
        @log_context(user_id=user.id, action="login")
        def process_login(user):
            ...

        with log_context(request_id=req_id, ip="192.168.1.1"):
            do_something()

    Args:
        **context: Context fields to add to log records

    Returns:
        Decorator or context manager
    """
    def decorator(func: Callable) -> Callable:
        def wrapper(*args, **kwargs):
            # Set context before function execution
            original_context = get_request_context()
            set_request_context({**original_context, **context})
            try:
                return func(*args, **kwargs)
            finally:
                # Restore original context
                set_request_context(original_context)
        return wrapper

    return decorator


@contextmanager
def log_duration(logger: logging.Logger, message: str, level: int = logging.INFO, **context):
    """
    Context manager for logging execution duration.

    Args:
        logger: Logger to use
        message: Message template (can include {duration_ms})
        level: Log level
        **context: Additional context to include

    Yields:
        None
    """
    start_time = time.time()
    try:
        yield
    finally:
        duration_ms = (time.time() - start_time) * 1000
        log_message = message.format(duration_ms=duration_ms)
        logger.log(level, log_message, extra={"duration_ms": duration_ms, **context})


def trace_call(logger: logging.Logger, name: Optional[str] = None):
    """
    Decorator for tracing function calls.

    Logs function entry, exit, and duration.

    Args:
        logger: Logger to use
        name: Optional function name override

    Returns:
        Decorator function
    """
    def decorator(func: Callable) -> Callable:
        func_name = name or func.__name__

        def wrapper(*args, **kwargs):
            logger.debug(f"Entering {func_name}", extra={"call_stack": func_name})
            start_time = time.time()

            try:
                result = func(*args, **kwargs)
                duration_ms = (time.time() - start_time) * 1000
                logger.debug(
                    f"Exiting {func_name} (duration: {duration_ms:.2f}ms)",
                    extra={"duration_ms": duration_ms, "result_type": type(result).__name__},
                )
                return result
            except Exception as e:
                duration_ms = (time.time() - start_time) * 1000
                logger.error(
                    f"Error in {func_name} after {duration_ms:.2f}ms: {e}",
                    extra={"duration_ms": duration_ms, "error": str(e)},
                )
                raise

        wrapper.__name__ = func.__name__
        wrapper.__doc__ = func.__doc__
        return wrapper

    return decorator


def structured_log(
    logger: logging.Logger,
    level: int,
    message: str,
    **extra_data
) -> None:
    """
    Log a structured message with automatic context.

    Args:
        logger: Logger to use
        level: Log level
        message: Log message
        **extra_data: Additional structured data

    Example:
        structured_log(logger, logging.INFO, "User login",
                     user_id="123", ip="192.168.1.1", method="jwt")
    """
    # Get request context if available
    context = get_request_context()
    if context:
        extra_data = {**context, **extra_data}

    logger.log(level, message, extra=extra_data)


def error_with_context(
    logger: logging.Logger,
    exception: Exception,
    message: Optional[str] = None,
    **extra_data
) -> None:
    """
    Log an error with full exception context and stack trace.

    Args:
        logger: Logger to use
        exception: The exception that occurred
        message: Optional custom message
        **extra_data: Additional structured data

    Example:
        try:
            risky_operation()
        except Exception as e:
            error_with_context(logger, e, "Failed to process request",
                             user_id=user.id, operation="process")
            raise
    """
    import traceback

    full_message = message or f"Exception occurred: {type(exception).__name__}: {exception}"

    structured_log(
        logger,
        logging.ERROR,
        full_message,
        exception_type=type(exception).__name__,
        exception_message=str(exception),
        traceback=traceback.format_exc(),
        **extra_data,
    )


def setup_log_correlation() -> None:
    """Set up automatic log correlation for the current context."""
    import threading

    thread_id = threading.current_thread().ident
    if thread_id not in get_request_context():
        set_request_context({"thread_id": thread_id})
