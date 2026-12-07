"""Document processing service for PDF extraction, cleaning, chunking, and indexing."""
import logging
from pathlib import Path
from typing import List, Optional
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.models import Document, DocumentStatus
from app.rag.bm25 import get_user_bm25_index
from app.rag.chunker import create_chunks
from app.rag.cleaner import clean_pages, remove_headers_footers
from app.rag.embeddings import get_embedder
from app.rag.loader import extract_text_from_pdf, get_pdf_metadata, is_scanned_pdf
from app.rag.vector_store import get_user_vector_store

logger = logging.getLogger(__name__)


class DocumentProcessor:
    """Processes uploaded documents through the RAG pipeline."""

    def __init__(self, db: AsyncSession):
        self.db = db
        self.embedder = get_embedder()

    async def process_document(self, document_id: UUID) -> bool:
        """
        Process a document through the full pipeline.
        Returns True if successful, False otherwise.
        """
        # Fetch document
        from sqlalchemy import select

        result = await self.db.execute(select(Document).where(Document.id == document_id))
        document = result.scalar_one_or_none()

        if not document:
            logger.error("Document not found: %s", document_id)
            return False

        try:
            # Update status to processing
            document.status = DocumentStatus.PROCESSING
            await self.db.commit()

            file_path = Path(document.file_path)

            # Step 1: Extract text from PDF
            logger.info("Extracting text from PDF: %s", document_id)
            pages = extract_text_from_pdf(file_path)

            if not pages:
                raise ValueError("No pages extracted from PDF")

            # Update page count
            document.pages = len(pages)

            # Step 2: Check if scanned
            if is_scanned_pdf(file_path):
                logger.warning("Document appears to be scanned (low text content): %s", document_id)
                # TODO: OCR processing if enabled
                if settings.ENABLE_OCR:
                    pass  # OCR would go here

            # Step 3: Clean text
            logger.info("Cleaning text: %s", document_id)
            pages = clean_pages(pages)
            pages = remove_headers_footers(pages)

            # Step 4: Chunk text
            logger.info("Chunking text: %s", document_id)
            chunks = create_chunks(
                pages=pages,
                document_id=str(document.id),
                file_name=document.file_name,
                user_id=str(document.user_id),
            )

            if not chunks:
                raise ValueError("No chunks generated from document")

            # Update chunk count
            document.chunks = len(chunks)

            # Step 5: Generate embeddings
            logger.info("Generating embeddings for %s chunks: %s", len(chunks), document_id)
            chunk_texts = [chunk.text for chunk in chunks]
            embeddings = self.embedder.encode(chunk_texts).tolist()

            # Step 6: Store in vector database
            logger.info("Storing in vector store: %s", document_id)
            vector_store = get_user_vector_store(str(document.user_id))
            metadatas = [
                {
                    "document_id": str(document.id),
                    "file_name": document.file_name,
                    "user_id": str(document.user_id),
                    "page_start": chunk.page_start,
                    "page_end": chunk.page_end,
                    "chunk_index": chunk.chunk_index,
                }
                for chunk in chunks
            ]

            ids = [f"{document.id}_{chunk.chunk_index}" for chunk in chunks]

            vector_store.add_documents(
                ids=ids,
                texts=chunk_texts,
                metadatas=metadatas,
                embeddings=embeddings,
            )

            # Step 7: Build BM25 index
            logger.info("Building BM25 index: %s", document_id)
            bm25_index = get_user_bm25_index(str(document.user_id))
            bm25_index.add_documents(
                ids=ids,
                texts=chunk_texts,
                metadatas=metadatas,
            )

            # Step 8: Update document status to ready
            document.status = DocumentStatus.READY
            document.error = None
            await self.db.commit()

            logger.info("Document processing completed successfully: %s", document_id)
            return True

        except Exception as e:
            logger.exception("Document processing failed: %s", document_id)
            document.status = DocumentStatus.FAILED
            document.error = str(e)
            await self.db.commit()
            return False


async def process_document_task(document_id: str) -> bool:
    """
    Standalone task function for Celery worker.
    Creates its own DB session.
    """
    from uuid import UUID
    from app.db.session import get_db_context

    async with get_db_context() as db:
        processor = DocumentProcessor(db)
        return await processor.process_document(UUID(document_id))