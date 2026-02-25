"""
FORGE — Logging Admin Interface
Django admin configuration for LogEntry and AuditLog models.
"""
from django.contrib import admin
from django.utils.html import format_html
from django.utils.timezone import gettext_lazy as _

from .models import AuditLog, LogEntry


@admin.register(LogEntry)
class LogEntryAdmin(admin.ModelAdmin):
    """Admin interface for LogEntry model."""

    list_display = (
        "created_at",
        "level_badge",
        "logger",
        "message_preview",
        "request_id_link",
        "user_display",
        "ip_address",
    )
    list_filter = (
        "level",
        "logger",
        "created_at",
        "request_id",
        "user_id",
    )
    search_fields = (
        "message",
        "request_id",
        "user_id",
        "ip_address",
        "traceback",
    )
    readonly_fields = (
        "created_at",
        "level",
        "logger",
        "message",
        "request_id",
        "user_id",
        "ip_address",
        "user_agent",
        "method",
        "path",
        "status_code",
        "traceback",
        "extra_data",
    )
    date_hierarchy = "created_at"

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return request.user.is_superuser

    @admin.display(description="Level")
    def level_badge(self, obj):
        colors = {
            LogEntry.LEVEL_CRITICAL: "red",
            LogEntry.LEVEL_ERROR: "orange",
            LogEntry.LEVEL_WARNING: "yellow",
            LogEntry.LEVEL_INFO: "blue",
            LogEntry.LEVEL_DEBUG: "green",
        }
        color = colors.get(obj.level, "gray")
        return format_html(
            '<span style="background-color: {}; color: white; padding: 2px 8px; border-radius: 3px;">{}</span>',
            color,
            obj.get_level_display(),
        )

    @admin.display(description="Message")
    def message_preview(self, obj):
        return obj.message[:100] + "..." if len(obj.message) > 100 else obj.message

    @admin.display(description="Request ID")
    def request_id_link(self, obj):
        if obj.request_id:
            return format_html('<code>{}</code>', obj.request_id)
        return "-"

    @admin.display(description="User")
    def user_display(self, obj):
        if obj.user_id:
            return format_html('<code>{}</code>', obj.user_id)
        return "-"

    def get_queryset(self, request):
        queryset = super().get_queryset(request)
        # Optimize queries
        return queryset.select_related()


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    """Admin interface for AuditLog model."""

    list_display = (
        "created_at",
        "level_badge",
        "action",
        "resource_type",
        "resource_id_link",
        "user_display",
        "request_id_link",
    )
    list_filter = (
        "action",
        "resource_type",
        "created_at",
        "request_id",
        "user_id",
    )
    search_fields = (
        "message",
        "request_id",
        "user_id",
        "resource_id",
    )
    readonly_fields = (
        "created_at",
        "level",
        "logger",
        "message",
        "action",
        "resource_type",
        "resource_id",
        "old_value",
        "new_value",
        "user_id",
        "request_id",
        "ip_address",
        "user_agent",
        "method",
        "path",
        "status_code",
        "traceback",
        "extra_data",
    )
    date_hierarchy = "created_at"

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return request.user.is_superuser

    @admin.display(description="Resource ID")
    def resource_id_link(self, obj):
        if obj.resource_id:
            return format_html('<code>{}</code>', obj.resource_id)
        return "-"

    @admin.display(description="User")
    def user_display(self, obj):
        if obj.user_id:
            return format_html('<code>{}</code>', obj.user_id)
        return "-"

    @admin.display(description="Request ID")
    def request_id_link(self, obj):
        if obj.request_id:
            return format_html('<code>{}</code>', obj.request_id)
        return "-"

    def get_queryset(self, request):
        queryset = super().get_queryset(request)
        return queryset.select_related()
