"""Celery tasks for document processing."""
from celery import shared_task
from app.services.celery_app import celery_app
from app.db.session import AsyncSessionLocal, get_db_context


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def process_document(self, document_id: str):
    """
    Process a document through the RAG pipeline.
    This runs in the Celery worker.
    """
    import asyncio
    from app.services.document_processor import process_document_task

    try:
        # Run the async processing function
        result = asyncio.run(process_document_task(document_id))
        return {"document_id": document_id, "success": result}
    except Exception as exc:
        # Retry on failure
        raise self.retry(exc=exc)