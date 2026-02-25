"""
FORGE — Health Check View
Returns status of all backend services: database, Redis, Celery, Ollama.
"""
import os
from datetime import datetime, timezone

import requests
from django.db import connection
from django.core.cache import cache
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthCheckView(APIView):
    """
    GET /api/health/
    Returns comprehensive health status of all services.
    """

    permission_classes = (permissions.AllowAny,)
    authentication_classes = []

    def get(self, request):
        services = {}
        overall_healthy = True

        # ── Database Check ─────────────────────────────
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
            services["database"] = "ok"
        except Exception as e:
            services["database"] = f"error: {str(e)}"
            overall_healthy = False

        # ── Redis Check ────────────────────────────────
        try:
            cache.set("health_check", "ok", timeout=10)
            result = cache.get("health_check")
            services["redis"] = "ok" if result == "ok" else "error: unexpected value"
            if result != "ok":
                overall_healthy = False
        except Exception as e:
            services["redis"] = f"error: {str(e)}"
            overall_healthy = False

        # ── Celery Check ───────────────────────────────
        try:
            from config.celery import app as celery_app

            inspector = celery_app.control.inspect(timeout=3.0)
            active = inspector.active()
            services["celery"] = "ok" if active is not None else "error: no workers"
            if active is None:
                overall_healthy = False
        except Exception as e:
            services["celery"] = f"error: {str(e)}"
            overall_healthy = False

        # ── Ollama Check ───────────────────────────────
        try:
            ollama_url = os.environ.get("OLLAMA_BASE_URL", "http://host.docker.internal:11434")
            resp = requests.get(f"{ollama_url}/api/tags", timeout=5)
            services["ollama"] = "ok" if resp.status_code == 200 else f"error: status {resp.status_code}"
            if resp.status_code != 200:
                overall_healthy = False
        except Exception:
            services["ollama"] = "unavailable"
            # Ollama is optional — don't mark overall as unhealthy

        response_data = {
            "status": "healthy" if overall_healthy else "degraded",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "version": "1.0.0",
            "services": services,
        }

        http_status = status.HTTP_200_OK if overall_healthy else status.HTTP_503_SERVICE_UNAVAILABLE
        return Response(response_data, status=http_status)
