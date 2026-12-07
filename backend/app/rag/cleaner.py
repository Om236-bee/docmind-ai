"""Text cleaning utilities for PDF content."""
import re
from typing import List
from app.rag.loader import PageContent


def clean_text(text: str) -> str:
    """Clean extracted text from PDF."""
    if not text:
        return ""

    # Fix hyphenation at line breaks
    text = re.sub(r'(\w+)-\n(\w+)', r'\1\2', text)

    # Remove repeated headers/footers (simple heuristic)
    lines = text.split('\n')
    cleaned_lines = []
    prev_line = ""

    for line in lines:
        line = line.strip()
        # Skip if line is very short and repeats
        if len(line) < 3 and line == prev_line:
            continue
        # Skip page numbers alone
        if re.match(r'^\d+$', line) and len(line) <= 4:
            continue
        cleaned_lines.append(line)
        prev_line = line

    text = '\n'.join(cleaned_lines)

    # Normalize whitespace
    text = re.sub(r'\n{3,}', '\n\n', text)  # Max 2 newlines
    text = re.sub(r' {2,}', ' ', text)  # Multiple spaces to single
    text = re.sub(r'\t+', ' ', text)  # Tabs to spaces

    return text.strip()


def clean_pages(pages: List[PageContent]) -> List[PageContent]:
    """Clean text for all pages."""
    return [
        PageContent(
            page_number=p.page_number,
            text=clean_text(p.text),
            char_count=len(clean_text(p.text)),
        )
        for p in pages
    ]


def remove_headers_footers(pages: List[PageContent], min_occurrence: int = 3) -> List[PageContent]:
    """Remove repeated headers and footers across pages."""
    if len(pages) < min_occurrence:
        return pages

    # Extract first and last lines of each page
    first_lines = []
    last_lines = []

    for page in pages:
        lines = page.text.strip().split('\n')
        if lines:
            first_lines.append(lines[0].strip())
            last_lines.append(lines[-1].strip())

    # Find lines that appear on many pages
    from collections import Counter
    first_counter = Counter(first_lines)
    last_counter = Counter(last_lines)

    repeated_first = {line for line, count in first_counter.items() if count >= min_occurrence}
    repeated_last = {line for line, count in last_counter.items() if count >= min_occurrence}

    # Remove repeated headers/footers
    cleaned_pages = []
    for page in pages:
        lines = page.text.strip().split('\n')
        if lines and lines[0].strip() in repeated_first:
            lines = lines[1:]
        if lines and lines[-1].strip() in repeated_last:
            lines = lines[:-1]

        cleaned_pages.append(PageContent(
            page_number=page.page_number,
            text='\n'.join(lines),
            char_count=len('\n'.join(lines)),
        ))

    return cleaned_pages