"""
GROUPSYNC OS — Celery Application Configuration
Production-ready Celery setup with structured logging.
"""
import logging
import os

from celery import Celery
from celery.signals import after_setup_task_logger, task_prerun, task_postrun

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.development")

app = Celery("groupsync-os")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

# Configure Celery logging
app.conf.update(
    task_ignore_result=True,
    task_acks_late=True,
    task_reject_on_worker_lost=True,
)

# ── Logging Configuration ────────────────────────────────────────────────────
# Get the main logger for celery tasks
celery_logger = logging.getLogger("celery")
celery_logger.setLevel(logging.INFO)


# Celery signal handlers for structured logging
@after_setup_task_logger.connect
def setup_task_logger(logger, *args, **kwargs):
    """Set up structured logging for celery tasks."""
    # Add request ID filter to task loggers
    from request_logs.filters import RequestIdFilter

    request_id_filter = RequestIdFilter()
    logger.addHandler(logging.StreamHandler())
    logger.addFilter(request_id_filter)


@task_prerun.connect
def task_prerun_signal(task_id, task, *args, **kwargs):
    """Log task start with structured context."""
    celery_logger.info(
        "Task started",
        extra={
            "task_id": task_id,
            "task_name": task.name,
            "task_queue": getattr(task, "queue", "default"),
        },
    )


@task_postrun.connect
def task_postrun_signal(task_id, task, *args, **kwargs):
    """Log task completion with structured context."""
    celery_logger.info(
        "Task completed",
        extra={
            "task_id": task_id,
            "task_name": task.name,
            "status": kwargs.get("state", "UNKNOWN"),
        },
    )


@app.task(bind=True, ignore_result=True)
def debug_task(self):
    """Debug task to verify Celery is working."""
    celery_logger.info(
        "Debug task executed",
        extra={
            "request": self.request,
        },
    )
