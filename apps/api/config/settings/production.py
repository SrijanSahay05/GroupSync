"""
FORGE — Django Production Settings
Extends base settings with production-hardened configuration.
"""
import os

import sentry_sdk
from sentry_sdk.integrations.celery import CeleryIntegration
from sentry_sdk.integrations.django import DjangoIntegration
from sentry_sdk.integrations.redis import RedisIntegration

from .base import *  # noqa: F401, F403

# ── Debug ──────────────────────────────────────────────────────────────────
DEBUG = False

# ── Security ───────────────────────────────────────────────────────────────
SECURE_SSL_REDIRECT = True
SECURE_HSTS_SECONDS = 31536000  # 1 year
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_BROWSER_XSS_FILTER = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
X_FRAME_OPTIONS = "DENY"
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# ── Static Files ───────────────────────────────────────────────────────────
STATICFILES_STORAGE = "whitenoise.storage.CompressedManifestStaticFilesStorage"

# ── CORS (restricted in production) ───────────────────────────────────────
CORS_ALLOW_ALL_ORIGINS = False

# ── Email ──────────────────────────────────────────────────────────────────
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"

# ── Sentry ─────────────────────────────────────────────────────────────────
SENTRY_DSN = os.environ.get("SENTRY_DSN", "")
if SENTRY_DSN:
    sentry_sdk.init(
        dsn=SENTRY_DSN,
        integrations=[
            DjangoIntegration(),
            CeleryIntegration(),
            RedisIntegration(),
        ],
        environment=os.environ.get("SENTRY_ENVIRONMENT", "production"),
        traces_sample_rate=0.1,
        send_default_pii=False,
    )

# ── Logging ────────────────────────────────────────────────────────────────
# Production logging uses JSON format and sends errors to Sentry
# Log level defaults to WARNING for production
production_log_level = os.environ.get("LOG_LEVEL", "WARNING").upper()

# Ensure logging config is properly initialized
from .logging import LOGGING, get_logging_config  # noqa: E402

# Rebuild logging config for production with specific overrides
LOGGING = get_logging_config()
LOGGING["root"]["level"] = production_log_level

# Sentry integration for production errors (already initialized above)
# The logging system will automatically send ERROR+ to Sentry via SentryHandler
