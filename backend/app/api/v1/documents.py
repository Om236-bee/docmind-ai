"""Documents API endpoints."""
import os
import shutil
from pathlib import Path
from uuid import uuid4
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.file_validation import sanitize_filename, validate_upload_file
from app.db.models import Document, DocumentStatus, User
from app.db.session import get_db
from app.schemas.document import DocumentListResponse, DocumentResponse, DocumentUploadResponse

router = APIRouter(prefix="/documents", tags=["Documents"])


# Storage directory for uploaded files
def get_upload_dir() -> Path:
    """Get upload directory, creating it if needed."""
    upload_dir = Path(settings.UPLOAD_DIR)
    try:
        upload_dir.mkdir(parents=True, exist_ok=True)
    except (OSError, PermissionError):
        # Fallback to local directory for development
        upload_dir = Path.cwd() / "uploads"
        upload_dir.mkdir(parents=True, exist_ok=True)
    return upload_dir


UPLOAD_DIR = get_upload_dir()


@router.post("/upload", response_model=DocumentUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Upload a PDF document.
    Validates file type (magic bytes), size (max 25MB), and sanitizes filename.
    """
    # Validate file
    is_valid, error = await validate_upload_file(file)
    if not is_valid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=error)

    # Sanitize filename
    safe_filename = sanitize_filename(file.filename)

    # Generate unique file path
    file_id = uuid4()
    file_extension = Path(safe_filename).suffix
    stored_filename = f"{file_id}{file_extension}"
    file_path = UPLOAD_DIR / str(current_user.id) / stored_filename
    file_path.parent.mkdir(parents=True, exist_ok=True)

    # Save file
    file_size = 0
    try:
        with open(file_path, "wb") as buffer:
            while chunk := await file.read(8192):
                file_size += len(chunk)
                buffer.write(chunk)
    except Exception as e:
        # Clean up on error
        if file_path.exists():
            file_path.unlink()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save file: {str(e)}",
        )

    # Create document record
    document = Document(
        id=file_id,
        user_id=current_user.id,
        file_name=safe_filename,
        file_path=str(file_path),
        file_size=file_size,
        pages=0,
        chunks=0,
        status=DocumentStatus.UPLOADED,
    )

    db.add(document)
    await db.commit()
    await db.refresh(document)

    # Trigger background processing task (Celery)
    try:
        from app.tasks.document_tasks import process_document
        process_document.delay(str(document.id))
    except Exception as e:
        # Log but don't fail the upload if Celery is not available
        import logging
        logging.getLogger(__name__).warning("Failed to queue document processing task: %s", str(e))

    return DocumentUploadResponse(
        id=str(document.id),
        file_name=document.file_name,
        file_size=document.file_size,
        status=document.status,
        message="Document uploaded successfully. Processing will begin shortly.",
    )


@router.get("", response_model=DocumentListResponse)
async def list_documents(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page"),
    status_filter: Optional[DocumentStatus] = Query(None, description="Filter by status"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    List user's documents with pagination and optional status filter.
    """
    # Build query
    query = select(Document).where(Document.user_id == current_user.id)

    if status_filter:
        query = query.where(Document.status == status_filter)

    # Get total count
    count_query = select(func.count(Document.id)).where(Document.user_id == current_user.id)
    if status_filter:
        count_query = count_query.where(Document.status == status_filter)

    total_result = await db.execute(count_query)
    total = total_result.scalar_one() or 0

    # Get paginated results
    query = query.order_by(desc(Document.created_at))
    query = query.offset((page - 1) * page_size).limit(page_size)

    result = await db.execute(query)
    documents = result.scalars().all()

    return DocumentListResponse(
        documents=[
            DocumentResponse(
                id=str(doc.id),
                file_name=doc.file_name,
                file_size=doc.file_size,
                pages=doc.pages,
                chunks=doc.chunks,
                status=doc.status,
                error=doc.error,
                created_at=doc.created_at.isoformat() if doc.created_at else "",
            )
            for doc in documents
        ],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{document_id}", response_model=DocumentResponse)
async def get_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Get a single document by ID.
    """
    from uuid import UUID

    result = await db.execute(
        select(Document).where(Document.id == UUID(document_id), Document.user_id == current_user.id)
    )
    document = result.scalar_one_or_none()

    if not document:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    return DocumentResponse(
        id=str(document.id),
        file_name=document.file_name,
        file_size=document.file_size,
        pages=document.pages,
        chunks=document.chunks,
        status=document.status,
        error=document.error,
        created_at=document.created_at.isoformat() if document.created_at else "",
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Delete a document and its associated file.
    """
    from uuid import UUID

    result = await db.execute(
        select(Document).where(Document.id == UUID(document_id), Document.user_id == current_user.id)
    )
    document = result.scalar_one_or_none()

    if not document:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    # Delete file from storage
    try:
        file_path = Path(document.file_path)
        if file_path.exists():
            file_path.unlink()
    except Exception:
        pass  # Log error but continue with DB deletion

    # Delete from database (cascades to related records)
    await db.delete(document)
    await db.commit()


@router.get("/{document_id}/status")
async def get_document_status(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Get document processing status (for polling).
    """
    from uuid import UUID

    result = await db.execute(
        select(Document).where(Document.id == UUID(document_id), Document.user_id == current_user.id)
    )
    document = result.scalar_one_or_none()

    if not document:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    return {
        "id": str(document.id),
        "status": document.status,
        "error": document.error,
        "pages": document.pages,
        "chunks": document.chunks,
    }