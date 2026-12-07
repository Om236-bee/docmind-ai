"""Document ingestion service with Celery tasks."""
import os
import shutil
from pathlib import Path
from uuid import UUID

from celery import shared_task
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.celery_app import celery_app
from app.core.config import settings
from app.db.models import Document, DocumentStatus
from app.db.session import get_db_context


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def process_document(self, document_id: str, user_id: str):
    """Process a document: extract text, chunk, embed, and store in vector DB."""
    import asyncio

    async def _process():
        async with get_db_context() as db:
            # Update status to processing
            await db.execute(
                update(Document)
                .where(Document.id == document_id)
                .values(status=DocumentStatus.PROCESSING, error=None)
            )
            await db.commit()

            try:
                # Get document
                result = await db.execute(
                    select(Document).where(Document.id == document_id)
                )
                document = result.scalar_one_or_none()

                if not document:
                    raise ValueError(f"Document {document_id} not found")

                # TODO: Phase 2 - Implement actual PDF processing
                # For now, simulate processing
                await db.execute(
                    update(Document)
                    .where(Document.id == document_id)
                    .values(
                        status=DocumentStatus.READY,
                        pages=1,
                        chunks=1,
                    )
                )
                await db.commit()

            except Exception as exc:
                await db.execute(
                    update(Document)
                    .where(Document.id == document_id)
                    .values(status=DocumentStatus.FAILED, error=str(exc))
                )
                await db.commit()
                raise self.retry(exc=exc)

    asyncio.run(_process())


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def ingest_document(self, document_id: str, user_id: str):
    """Full ingestion pipeline for a document."""
    # This will be implemented in Phase 2
    return process_document.delay(document_id, user_id)


def save_upload_file(file_content: bytes, filename: str, user_id: UUID) -> Path:
    """Save uploaded file to disk."""
    user_upload_dir = Path(settings.UPLOAD_DIR) / str(user_id)
    user_upload_dir.mkdir(parents=True, exist_ok=True)

    file_path = user_upload_dir / filename
    with open(file_path, "wb") as f:
        f.write(file_content)

    return file_path


def delete_document_files(document: Document):
    """Delete document files from disk."""
    file_path = Path(document.file_path)
    if file_path.exists():
        file_path.unlink()

    # Try to remove parent directory if empty
    try:
        file_path.parent.rmdir()
    except OSError:
        pass