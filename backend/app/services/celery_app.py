"""Celery application for background tasks."""
from celery import Celery
from app.core.config import settings

celery_app = Celery(
    "documind",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=[
        "app.services.ingestion_service",
        "app.tasks.document_tasks",
    ],
)

# Configuration
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_time_limit=3600,  # 1 hour max per task
    task_soft_time_limit=3300,  # 55 minutes soft limit
    worker_prefetch_multiplier=1,
    worker_max_tasks_per_child=100,
    result_expires=86400,  # 24 hours
    beat_schedule={},
)

# Task routes
celery_app.conf.task_routes = {
    "app.services.ingestion_service.process_document": {"queue": "ingestion"},
    "app.services.ingestion_service.ingest_document": {"queue": "ingestion"},
    "app.tasks.document_tasks.process_document": {"queue": "document_processing"},
}