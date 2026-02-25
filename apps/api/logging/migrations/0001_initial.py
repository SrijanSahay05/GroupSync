"""
FORGE — Logging App Initial Migration
Creates LogEntry and AuditLog models for persistent logging.
"""
from django.db import migrations, models
import uuid


class Migration(migrations.Migration):
    """Initial migration for logging app."""

    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="LogEntry",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                (
                    "created_at",
                    models.DateTimeField(db_index=True),
                ),
                (
                    "updated_at",
                    models.DateTimeField(auto_now=True),
                ),
                (
                    "is_deleted",
                    models.BooleanField(default=False, db_index=True),
                ),
                (
                    "deleted_at",
                    models.DateTimeField(blank=True, null=True),
                ),
                (
                    "level",
                    models.PositiveIntegerField(
                        choices=[
                            (50, "Critical"),
                            (40, "Error"),
                            (30, "Warning"),
                            (20, "Info"),
                            (10, "Debug"),
                            (0, "NotSet"),
                        ],
                        db_index=True,
                        default=20,
                        help_text="Logging level (CRITICAL=50, ERROR=40, WARNING=30, INFO=20, DEBUG=10)",
                    ),
                ),
                (
                    "logger",
                    models.CharField(
                        db_index=True,
                        max_length=255,
                        help_text="Name of the logger that generated this entry",
                    ),
                ),
                (
                    "message",
                    models.TextField(help_text="Main log message content"),
                ),
                (
                    "request_id",
                    models.CharField(
                        blank=True,
                        db_index=True,
                        max_length=64,
                        help_text="Correlation ID for request tracing",
                    ),
                ),
                (
                    "user_id",
                    models.CharField(
                        blank=True,
                        db_index=True,
                        max_length=64,
                        help_text="ID of the associated user (if any)",
                    ),
                ),
                (
                    "ip_address",
                    models.GenericIPAddressField(
                        blank=True,
                        null=True,
                        help_text="Client IP address",
                    ),
                ),
                (
                    "user_agent",
                    models.TextField(
                        blank=True,
                        null=True,
                        help_text="User agent string from request",
                    ),
                ),
                (
                    "method",
                    models.CharField(
                        blank=True,
                        max_length=10,
                        null=True,
                        help_text="HTTP method (GET, POST, etc.)",
                    ),
                ),
                (
                    "path",
                    models.CharField(
                        blank=True,
                        max_length=1024,
                        null=True,
                        help_text="Request path/URL",
                    ),
                ),
                (
                    "status_code",
                    models.PositiveSmallIntegerField(
                        blank=True,
                        null=True,
                        help_text="HTTP response status code",
                    ),
                ),
                (
                    "traceback",
                    models.TextField(
                        blank=True,
                        null=True,
                        help_text="Full stack trace for errors",
                    ),
                ),
                (
                    "extra_data",
                    models.JSONField(
                        blank=True,
                        null=True,
                        help_text="Additional structured data as JSON",
                    ),
                ),
            ],
            options={
                "verbose_name": "Log Entry",
                "verbose_name_plural": "Log Entries",
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(fields=["level", "created_at"]),
                    models.Index(fields=["logger", "level"]),
                    models.Index(fields=["request_id"]),
                    models.Index(fields=["user_id"]),
                    models.Index(fields=["path"]),
                    models.Index(
                        name="log_entry_extra_data_idx",
                        fields=["extra_data"],
                        opclasses=["jsonb_path_ops"],
                    ),
                ],
                "constraints": [
                    models.CheckConstraint(
                        condition=models.Q(("level__gte", 0), ("level__lte", 50)),
                        name="valid_log_level",
                    ),
                ],
            },
        ),
        migrations.CreateModel(
            name="AuditLog",
            fields=[
                (
                    "logentry_ptr",
                    models.OneToOneField(
                        auto_created=True,
                        parent_link=True,
                        primary_key=True,
                        serialize=False,
                        to="logging.logentry",
                    ),
                ),
                (
                    "action",
                    models.CharField(
                        max_length=64,
                        help_text="Action performed (CREATE, UPDATE, DELETE, LOGIN, etc.)",
                    ),
                ),
                (
                    "resource_type",
                    models.CharField(
                        max_length=64,
                        help_text="Type of resource affected",
                    ),
                ),
                (
                    "resource_id",
                    models.CharField(
                        blank=True,
                        max_length=64,
                        null=True,
                        help_text="ID of the resource affected",
                    ),
                ),
                (
                    "old_value",
                    models.JSONField(
                        blank=True,
                        null=True,
                        help_text="Previous state of the resource (for updates)",
                    ),
                ),
                (
                    "new_value",
                    models.JSONField(
                        blank=True,
                        null=True,
                        help_text="New state of the resource (for updates)",
                    ),
                ),
            ],
            options={
                "verbose_name": "Audit Log",
                "verbose_name_plural": "Audit Logs",
            },
            bases=("logging.logentry",),
        ),
    ]
