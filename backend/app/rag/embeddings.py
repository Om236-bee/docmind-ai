"""Embeddings module using sentence-transformers."""
from typing import List, Optional
import numpy as np
from sentence_transformers import SentenceTransformer

from app.core.config import settings


class EmbeddingModel:
    """Wrapper for sentence-transformers model."""

    _instance: Optional['EmbeddingModel'] = None
    _model: Optional[SentenceTransformer] = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __init__(self):
        if self._model is None:
            self._load_model()

    def _load_model(self):
        """Load the embedding model."""
        self._model = SentenceTransformer(
            settings.EMBEDDING_MODEL,
            device=settings.EMBEDDING_DEVICE,
        )

    def encode(self, texts: List[str], batch_size: int = 32, show_progress_bar: bool = False) -> np.ndarray:
        """Encode texts to embeddings."""
        if self._model is None:
            self._load_model()

        embeddings = self._model.encode(
            texts,
            batch_size=batch_size,
            show_progress_bar=show_progress_bar,
            convert_to_numpy=True,
            normalize_embeddings=True,
        )
        return embeddings

    def encode_single(self, text: str) -> np.ndarray:
        """Encode a single text."""
        return self.encode([text])[0]

    @property
    def dimension(self) -> int:
        """Get embedding dimension."""
        if self._model is None:
            self._load_model()
        return self._model.get_sentence_embedding_dimension()


def get_embedding_model() -> EmbeddingModel:
    """Get the singleton embedding model instance."""
    return EmbeddingModel()


# Wrapper for backward compatibility with document_processor
def get_embedder() -> EmbeddingModel:
    """Get the singleton embedding model instance (alias for get_embedding_model)."""
    return get_embedding_model()