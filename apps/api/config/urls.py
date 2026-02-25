"""
FORGE — Root URL Configuration
"""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

urlpatterns = [
    # ── Admin ──────────────────────────────────────────────────────────────
    path("admin/", admin.site.urls),

    # ── API ────────────────────────────────────────────────────────────────
    path("api/", include("core.urls")),
    path("api/auth/", include("accounts.urls")),
    path("api/health/", include("health.urls")),
    path("api/", include("groupsync.urls")),

    # ── API Documentation ─────────────────────────────────────────────────
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    path(
        "api/redoc/",
        SpectacularRedocView.as_view(url_name="schema"),
        name="redoc",
    ),
]

# ── Debug Toolbar (dev only) ───────────────────────────────────────────────
from django.conf import settings  # noqa: E402

if settings.DEBUG:
    try:
        import debug_toolbar  # noqa: F401

        urlpatterns = [
            path("__debug__/", include("debug_toolbar.urls")),
        ] + urlpatterns
    except ImportError:
        pass
