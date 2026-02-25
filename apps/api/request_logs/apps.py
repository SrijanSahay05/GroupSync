"""
FORGE — Logging App Configuration
"""

from django.apps import AppConfig


class LoggingConfig(AppConfig):
    """Logging application configuration."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "request_logs"
    verbose_name = "Logging"

    def ready(self):
        """Import signals when Django starts."""
        import logging as py_logging

        # Import middleware to register it
        from .middleware import RequestLoggingMiddleware

        py_logging.info("Logging system initialized")
