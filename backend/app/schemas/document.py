"""Pydantic schemas for documents and dashboard."""
from typing import Optional, List
from pydantic import BaseModel, Field
from app.db.models import DocumentStatus


class DocumentResponse(BaseModel):
    """Document response schema."""

    id: str
    file_name: str
    file_size: int
    pages: int
    chunks: int
    status: DocumentStatus
    error: Optional[str] = None
    created_at: str

    class Config:
        from_attributes = True


class DocumentUploadResponse(BaseModel):
    """Document upload response schema."""

    id: str
    file_name: str
    file_size: int
    status: DocumentStatus
    message: str


class DocumentListResponse(BaseModel):
    """Document list response schema."""

    documents: List[DocumentResponse]
    total: int
    page: int
    page_size: int


class DashboardStatsResponse(BaseModel):
    """Dashboard stats response schema."""

    total_documents: int
    total_pages: int
    total_chunks: int
    total_conversations: int
    processing_documents: int
    ready_documents: int
    failed_documents: int