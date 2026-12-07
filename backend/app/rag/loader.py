"""PDF document loader using PyMuPDF."""
import fitz  # PyMuPDF
from pathlib import Path
from typing import List, Dict, Any
from dataclasses import dataclass


@dataclass
class PageContent:
    """Content of a single page."""
    page_number: int
    text: str
    char_count: int


def extract_text_from_pdf(file_path: Path) -> List[PageContent]:
    """Extract text from PDF file, page by page."""
    pages = []

    with fitz.open(file_path) as doc:
        for page_num, page in enumerate(doc, start=1):
            text = page.get_text()
            pages.append(PageContent(
                page_number=page_num,
                text=text,
                char_count=len(text),
            ))

    return pages


def get_pdf_metadata(file_path: Path) -> Dict[str, Any]:
    """Extract metadata from PDF."""
    with fitz.open(file_path) as doc:
        metadata = doc.metadata or {}
        return {
            "page_count": doc.page_count,
            "title": metadata.get("title", ""),
            "author": metadata.get("author", ""),
            "subject": metadata.get("subject", ""),
            "creator": metadata.get("creator", ""),
            "producer": metadata.get("producer", ""),
            "creation_date": metadata.get("creationDate", ""),
            "modification_date": metadata.get("modDate", ""),
        }


def is_scanned_pdf(file_path: Path, text_threshold: int = 100) -> bool:
    """Check if PDF appears to be scanned (low text content)."""
    pages = extract_text_from_pdf(file_path)
    total_text = sum(p.char_count for p in pages)
    avg_text_per_page = total_text / len(pages) if pages else 0
    return avg_text_per_page < text_threshold