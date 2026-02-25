"""
FORGE — Log Entry Model
Database-backed log storage for persistent logging.
"""
import json
from typing import Any, Dict, Optional

from django.db import models
from django.utils import timezone

from core.models import SoftDeleteModel, TimeStampedModel


class LogEntry(TimeStampedModel, SoftDeleteModel):
    """
    Database-backed log entry model.

    Stores structured log data for querying, analysis, and audit trails.
    Supports log levels from CRITICAL to DEBUG and includes metadata
    for filtering and search.
    """

    # Log level choices matching Python logging levels
    LEVEL_CRITICAL = 50
    LEVEL_ERROR = 40
    LEVEL_WARNING = 30
    LEVEL_INFO = 20
    LEVEL_DEBUG = 10
    LEVEL_NOTSET = 0

    LEVEL_CHOICES = [
        (LEVEL_CRITICAL, "Critical"),
        (LEVEL_ERROR, "Error"),
        (LEVEL_WARNING, "Warning"),
        (LEVEL_INFO, "Info"),
        (LEVEL_DEBUG, "Debug"),
        (LEVEL_NOTSET, "NotSet"),
    ]

    # Primary key uses UUID for distributed system compatibility
    id = models.UUIDField(primary_key=True, default=None, editable=False)
    created_at = models.DateTimeField(db_index=True)

    # Log metadata
    level = models.PositiveIntegerField(
        choices=LEVEL_CHOICES,
        default=LEVEL_INFO,
        db_index=True,
        help_text="Logging level (CRITICAL=50, ERROR=40, WARNING=30, INFO=20, DEBUG=10)",
    )
    logger = models.CharField(
        max_length=255,
        db_index=True,
        help_text="Name of the logger that generated this entry",
    )
    message = models.TextField(
        help_text="Main log message content",
    )

    # Request/execution context (nullable for non-request logs)
    request_id = models.CharField(
        max_length=64,
        blank=True,
        null=True,
        db_index=True,
        help_text="Correlation ID for request tracing",
    )
    user_id = models.CharField(
        max_length=64,
        blank=True,
        null=True,
        db_index=True,
        help_text="ID of the associated user (if any)",
    )
    ip_address = models.GenericIPAddressField(
        blank=True,
        null=True,
        help_text="Client IP address",
    )
    user_agent = models.TextField(
        blank=True,
        null=True,
        help_text="User agent string from request",
    )
    method = models.CharField(
        max_length=10,
        blank=True,
        null=True,
        help_text="HTTP method (GET, POST, etc.)",
    )
    path = models.CharField(
        max_length=1024,
        blank=True,
        null=True,
        help_text="Request path/URL",
    )
    status_code = models.PositiveSmallIntegerField(
        blank=True,
        null=True,
        help_text="HTTP response status code",
    )

    # Stack trace and additional context
    traceback = models.TextField(
        blank=True,
        null=True,
        help_text="Full stack trace for errors",
    )
    extra_data = models.JSONField(
        blank=True,
        null=True,
        help_text="Additional structured data as JSON",
    )

    class Meta:
        verbose_name = "Log Entry"
        verbose_name_plural = "Log Entries"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["level", "created_at"]),
            models.Index(fields=["logger", "level"]),
            models.Index(fields=["request_id"]),
            models.Index(fields=["user_id"]),
            models.Index(fields=["path"]),
            # GIN index for JSONB queries (PostgreSQL)
            models.Index(name="log_entry_extra_data_idx", fields=["extra_data"], opclasses=["jsonb_path_ops"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(level__gte=0) & models.Q(level__lte=50),
                name="valid_log_level",
            )
        ]

    def __str__(self) -> str:
        """Return string representation of the log entry."""
        return f"[{self.get_level_display()}] {self.logger}: {self.message[:100]}"

    def save(self, *args, **kwargs):
        """Override save to handle default values."""
        if not self.id:
            # Generate UUID for new entries
            from uuid import uuid4

            self.id = uuid4()
        if not self.created_at:
            self.created_at = timezone.now()
        super().save(*args, **kwargs)

    # Helper methods for querying
    @classmethod
    def create_from_record(cls, record: Any, request_id: Optional[str] = None) -> "LogEntry":
        """
        Create a LogEntry instance from a Python logging LogRecord.

        Args:
            record: Python logging.LogRecord instance
            request_id: Optional request correlation ID

        Returns:
            LogEntry instance ready to be saved
        """
        extra_data = getattr(record, "extra_data", None)
        if isinstance(extra_data, dict):
            # Convert any non-serializable values to strings
            extra_data = cls._serialize_extra_data(extra_data)

        return cls(
            id=record.__dict__.get("uuid", None),  # May already have UUID
            created_at=timezone.datetime.fromtimestamp(record.created),
            level=record.levelno,
            logger=record.name,
            message=record.getMessage(),
            request_id=request_id,
            user_id=getattr(record, "user_id", None),
            ip_address=getattr(record, "ip_address", None),
            user_agent=getattr(record, "user_agent", None),
            method=getattr(record, "method", None),
            path=getattr(record, "path", None),
            status_code=getattr(record, "status_code", None),
            traceback=getattr(record, "traceback", None),
            extra_data=extra_data,
        )

    @staticmethod
    def _serialize_extra_data(data: Dict[str, Any]) -> Dict[str, Any]:
        """Recursively serialize extra data to JSON-serializable format."""
        serialized = {}
        for key, value in data.items():
            if isinstance(value, (str, int, float, bool, type(None))):
                serialized[key] = value
            elif isinstance(value, (list, tuple)):
                serialized[key] = [LogEntry._serialize_extra_data(v) if isinstance(v, dict) else str(v) for v in value]
            elif isinstance(value, dict):
                serialized[key] = LogEntry._serialize_extra_data(value)
            else:
                # Convert any other type to string representation
                serialized[key] = str(value)
        return serialized

    # Query builders for common log queries
    @classmethod
    def get_recent(cls, limit: int = 100, level_min: int = 0) -> models.QuerySet:
        """Get recent log entries."""
        return cls.objects.filter(level__gte=level_min).order_by("-created_at")[:limit]

    @classmethod
    def get_by_level(cls, level: int) -> models.QuerySet:
        """Get logs by level."""
        return cls.objects.filter(level=level).order_by("-created_at")

    @classmethod
    def get_by_logger(cls, logger_name: str) -> models.QuerySet:
        """Get logs by logger name."""
        return cls.objects.filter(logger=logger_name).order_by("-created_at")

    @classmethod
    def get_by_request(cls, request_id: str) -> models.QuerySet:
        """Get all logs for a specific request."""
        return cls.objects.filter(request_id=request_id).order_by("created_at")

    @classmethod
    def get_errors(cls, hours: int = 24) -> models.QuerySet:
        """Get error and critical logs within timeframe."""
        cutoff = timezone.now() - timezone.timedelta(hours=hours)
        return cls.objects.filter(
            level__gte=cls.LEVEL_ERROR,
            created_at__gte=cutoff,
        ).order_by("-created_at")


class AuditLog(LogEntry):
    """
    Specialized log entry for audit trails.

    Extends LogEntry with additional fields for compliance and audit requirements.
    Uses database table inheritance pattern.
    """

    action = models.CharField(
        max_length=64,
        help_text="Action performed (CREATE, UPDATE, DELETE, LOGIN, etc.)",
    )
    resource_type = models.CharField(
        max_length=64,
        help_text="Type of resource affected",
    )
    resource_id = models.CharField(
        max_length=64,
        blank=True,
        null=True,
        help_text="ID of the resource affected",
    )
    old_value = models.JSONField(
        blank=True,
        null=True,
        help_text="Previous state of the resource (for updates)",
    )
    new_value = models.JSONField(
        blank=True,
        null=True,
        help_text="New state of the resource (for updates)",
    )

    class Meta(LogEntry.Meta):
        verbose_name = "Audit Log"
        verbose_name_plural = "Audit Logs"

    def __str__(self) -> str:
        return f"[AUDIT] {self.action} on {self.resource_type}:{self.resource_id}"
