"""Application configuration using Pydantic Settings."""
from functools import lru_cache
from pathlib import Path
from typing import Optional

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    # Application
    APP_NAME: str = "DocuMind AI"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False
    API_PREFIX: str = "/api/v1"

    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # Database
    DATABASE_URL: str = Field(
        default="postgresql+asyncpg://postgres:postgres@localhost:5432/documind",
        description="PostgreSQL async connection string",
    )

    # JWT Auth
    JWT_SECRET_KEY: str = Field(
        default="your-super-secret-key-change-in-production",
        description="Secret key for JWT token signing",
    )
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    JWT_REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Gemini API
    GEMINI_API_KEY: str = Field(default="", description="Google Gemini API key")
    GEMINI_MODEL: str = Field(default="gemini-1.5-flash", description="Gemini model name")

    # Embeddings
    EMBEDDING_MODEL: str = Field(
        default="BAAI/bge-small-en-v1.5",
        description="Sentence transformer model for embeddings",
    )
    EMBEDDING_DEVICE: str = Field(default="cpu", description="Device for embeddings (cpu/cuda)")

    # Chunking
    CHUNK_SIZE: int = Field(default=800, description="Chunk size in tokens")
    CHUNK_OVERLAP: int = Field(default=120, description="Chunk overlap in tokens")

    # RAG Settings
    TOP_K_VECTOR: int = Field(default=20, description="Top k for vector search")
    TOP_K_BM25: int = Field(default=20, description="Top k for BM25 search")
    TOP_K_FINAL: int = Field(default=8, description="Final top k after RRF")
    ENABLE_RERANK: bool = Field(default=False, description="Enable cross-encoder reranking")
    RERANK_MODEL: str = Field(
        default="cross-encoder/ms-marco-MiniLM-L-6-v2",
        description="Cross-encoder model for reranking",
    )

    # OCR
    ENABLE_OCR: bool = Field(default=False, description="Enable OCR for scanned PDFs")
    TESSERACT_CMD: str = Field(default="tesseract", description="Path to tesseract executable")

    # File Upload
    MAX_FILE_SIZE_MB: int = Field(default=25, description="Max file size in MB")
    ALLOWED_EXTENSIONS: list[str] = Field(default=[".pdf"], description="Allowed file extensions")
    UPLOAD_DIR: str = Field(default="/app/uploads", description="Upload directory")

    # Vector Store
    CHROMA_PERSIST_DIR: str = Field(
        default="/app/chroma_data", description="ChromaDB persistence directory"
    )
    CHROMA_COLLECTION_PREFIX: str = Field(
        default="user_", description="Prefix for user collections"
    )

    # CORS
    CORS_ORIGINS: list[str] = Field(
        default=["http://localhost:5173", "http://localhost:3000"],
        description="Allowed CORS origins",
    )

    # Rate Limiting
    RATE_LIMIT_REQUESTS: int = Field(default=100, description="Requests per minute")
    RATE_LIMIT_WINDOW: int = Field(default=60, description="Rate limit window in seconds")

    # Celery/Redis
    REDIS_URL: str = Field(default="redis://localhost:6379/0", description="Redis URL")
    CELERY_BROKER_URL: str = Field(default="redis://localhost:6379/0", description="Celery broker")
    CELERY_RESULT_BACKEND: str = Field(default="redis://localhost:6379/0", description="Celery backend")

    # Logging
    LOG_LEVEL: str = Field(default="INFO", description="Logging level")

    @field_validator("CORS_ORIGINS", "ALLOWED_EXTENSIONS", mode="before")
    @classmethod
    def parse_csv_fields(cls, v: str | list[str]) -> list[str]:
        if isinstance(v, str):
            return [item.strip() for item in v.split(",") if item.strip()]
        return v

    @property
    def upload_path(self) -> Path:
        """Get upload directory as Path."""
        return Path(self.UPLOAD_DIR)

    @property
    def chroma_path(self) -> Path:
        """Get ChromaDB directory as Path."""
        return Path(self.CHROMA_PERSIST_DIR)


@lru_cache
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()


settings = get_settings()