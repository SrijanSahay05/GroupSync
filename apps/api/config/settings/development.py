"""
FORGE — Django Development Settings
Extends base settings with development-specific configuration.
"""
from .base import *  # noqa: F401, F403

# ── Debug ──────────────────────────────────────────────────────────────────
DEBUG = True

# ── Additional Apps ────────────────────────────────────────────────────────
INSTALLED_APPS += [
    "debug_toolbar",
]

# ── Additional Middleware ──────────────────────────────────────────────────
MIDDLEWARE.insert(0, "debug_toolbar.middleware.DebugToolbarMiddleware")

# ── Debug Toolbar ──────────────────────────────────────────────────────────
INTERNAL_IPS = [
    "127.0.0.1",
    "localhost",
]

# Docker internal IPs for debug toolbar
import socket
hostname, _, ips = socket.gethostbyname_ex(socket.gethostname())
INTERNAL_IPS += [".".join(ip.split(".")[:-1] + ["1"]) for ip in ips]

# ── Email ──────────────────────────────────────────────────────────────────
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"

# ── CORS (permissive in development) ──────────────────────────────────────
CORS_ALLOW_ALL_ORIGINS = True

# ── Static Files ───────────────────────────────────────────────────────────
STATICFILES_STORAGE = "django.contrib.staticfiles.storage.StaticFilesStorage"

# ── REST Framework (add browsable API in dev) ─────────────────────────────
REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"] = [  # noqa: F405
    "rest_framework.renderers.JSONRenderer",
    "rest_framework.renderers.BrowsableAPIRenderer",
]

# ── Logging ────────────────────────────────────────────────────────────────
# Override to enable verbose logging in development
LOGGING["root"]["level"] = "DEBUG"  # noqa: F405
LOGGING["loggers"]["django.db.backends"]["level"] = "DEBUG"  # noqa: F405

# Enable SQL logging for development
SQL_LOGGING = True
