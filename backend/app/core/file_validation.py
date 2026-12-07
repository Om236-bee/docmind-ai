"""File validation utilities for secure uploads."""
import magic
from pathlib import Path
from typing import Tuple, Optional
from fastapi import UploadFile, HTTPException

from app.core.config import settings


# Allowed file types and their magic bytes
ALLOWED_MIME_TYPES = {
    "application/pdf": [b"%PDF"],
}

MAX_FILE_SIZE = 25 * 1024 * 1024  # 25MB


def validate_file_type(file: UploadFile) -> Tuple[bool, Optional[str]]:
    """
    Validate file type by checking magic bytes.
    Returns (is_valid, error_message).
    """
    # Read first 8KB for magic byte detection
    file.file.seek(0)
    header = file.file.read(8192)
    file.file.seek(0)

    # Check magic bytes
    mime_type = magic.from_buffer(header, mime=True)

    if mime_type not in ALLOWED_MIME_TYPES:
        return False, f"File type not allowed. Only PDF files are supported. Detected: {mime_type}"

    # Verify magic bytes match expected patterns
    expected_patterns = ALLOWED_MIME_TYPES[mime_type]
    if not any(header.startswith(pattern) for pattern in expected_patterns):
        return False, "File content does not match PDF format"

    return True, None


def validate_file_size(file: UploadFile) -> Tuple[bool, Optional[str]]:
    """
    Validate file size.
    Returns (is_valid, error_message).
    """
    file.file.seek(0, 2)  # Seek to end
    size = file.file.tell()
    file.file.seek(0)

    if size > MAX_FILE_SIZE:
        return False, f"File size exceeds maximum allowed size of {MAX_FILE_SIZE // (1024*1024)}MB"

    if size == 0:
        return False, "File is empty"

    return True, None


def sanitize_filename(filename: str) -> str:
    """
    Sanitize filename to prevent path traversal and other issues.
    """
    # Remove path components
    filename = Path(filename).name

    # Remove dangerous characters
    filename = "".join(c for c in filename if c.isalnum() or c in ".-_ ")

    # Limit length
    if len(filename) > 255:
        name, ext = Path(filename).stem, Path(filename).suffix
        filename = name[:255 - len(ext)] + ext

    return filename


async def validate_upload_file(file: UploadFile) -> Tuple[bool, Optional[str]]:
    """
    Comprehensive file validation.
    Returns (is_valid, error_message).
    """
    # Check filename
    if not file.filename:
        return False, "No filename provided"

    # Check file extension
    if not file.filename.lower().endswith(".pdf"):
        return False, "Only PDF files are allowed (.pdf extension required)"

    # Validate size
    size_valid, size_error = validate_file_size(file)
    if not size_valid:
        return False, size_error

    # Validate type via magic bytes
    type_valid, type_error = validate_file_type(file)
    if not type_valid:
        return False, type_error

    return True, None