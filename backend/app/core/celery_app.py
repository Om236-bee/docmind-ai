"""Celery application configuration."""
from celery import Celery
from app.core.config import settings

celery_app = Celery(
    "documind",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=["app.tasks.document_tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_time_limit=3600,  # 1 hour max
    worker_prefetch_multiplier=1,
    task_acks_late=True,
)

# Configure task routes
celery_app.conf.task_routes = {
    "app.tasks.document_tasks.process_document": {"queue": "document_processing"},
}