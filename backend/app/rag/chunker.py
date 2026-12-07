"""Text chunking using LangChain's RecursiveCharacterTextSplitter."""
from typing import List, Dict, Any
from dataclasses import dataclass

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.core.config import settings
from app.rag.loader import PageContent


@dataclass
class Chunk:
    """A text chunk with metadata."""
    text: str
    page_start: int
    page_end: int
    chunk_index: int
    metadata: Dict[str, Any]


def create_chunks(
    pages: List[PageContent],
    document_id: str,
    file_name: str,
    user_id: str,
) -> List[Chunk]:
    """Create chunks from page content."""
    # Combine all text with page markers
    full_text = ""
    page_boundaries = []  # (page_num, char_index)

    for page in pages:
        page_boundaries.append((page.page_number, len(full_text)))
        full_text += f"\n\n--- PAGE {page.page_number} ---\n\n{page.text}"

    # Create text splitter
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=settings.CHUNK_SIZE,
        chunk_overlap=settings.CHUNK_OVERLAP,
        length_function=len,
        separators=["\n\n", "\n", ". ", " ", ""],
    )

    # Split text
    texts = splitter.split_text(full_text)

    # Create chunks with metadata
    chunks = []
    for i, text in enumerate(texts):
        # Find page range for this chunk
        chunk_start = full_text.find(text)
        chunk_end = chunk_start + len(text)

        page_start = 1
        page_end = len(pages)

        for page_num, char_idx in page_boundaries:
            if char_idx <= chunk_start:
                page_start = page_num
            if char_idx <= chunk_end:
                page_end = page_num

        chunks.append(Chunk(
            text=text,
            page_start=page_start,
            page_end=page_end,
            chunk_index=i,
            metadata={
                "document_id": document_id,
                "file_name": file_name,
                "user_id": user_id,
                "page_start": page_start,
                "page_end": page_end,
                "chunk_index": i,
            },
        ))

    return chunks


def estimate_tokens(text: str) -> int:
    """Rough token estimation (4 chars per token)."""
    return len(text) // 4


# Wrapper function for backward compatibility with document_processor
def chunk_pages(pages: List[PageContent]) -> List[Chunk]:
    """
    Create chunks from page content (simplified wrapper).
    Uses default document_id, file_name, user_id for backward compatibility.
    """
    return create_chunks(
        pages=pages,
        document_id="unknown",
        file_name="unknown",
        user_id="unknown",
    )