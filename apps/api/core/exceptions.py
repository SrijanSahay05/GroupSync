"""
FORGE — Core Exception Handler
Custom DRF exception handler with consistent error format.
"""
from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.views import exception_handler


def custom_exception_handler(exc, context):
    """
    Custom exception handler that returns consistent error format:
    {
        "error": {
            "code": "error_code",
            "message": "Human-readable message",
            "details": { ... }
        }
    }
    """
    response = exception_handler(exc, context)

    if response is not None:
        error_data = {
            "error": {
                "code": _get_error_code(exc),
                "message": _get_error_message(exc, response),
                "details": response.data if isinstance(response.data, dict) else {"detail": response.data},
            }
        }
        response.data = error_data

    return response


def _get_error_code(exc):
    """Extract error code from exception."""
    if hasattr(exc, "default_code"):
        return exc.default_code
    return "error"


def _get_error_message(exc, response):
    """Extract human-readable message from exception."""
    if hasattr(exc, "detail"):
        if isinstance(exc.detail, str):
            return exc.detail
        if isinstance(exc.detail, list):
            return exc.detail[0] if exc.detail else "An error occurred."
    return "An error occurred."


class ServiceUnavailable(APIException):
    """Custom exception for unavailable external services."""

    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "Service temporarily unavailable. Please try again later."
    default_code = "service_unavailable"
